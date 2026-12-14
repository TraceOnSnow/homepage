#!/usr/bin/env python3
"""Exercise publication with temporary files, fake time and no network/builds."""
import importlib.util
import fcntl
import json
import io
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('publisher', Path(__file__).with_name('publish-library.py'))
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)


class PublicationTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix='homepage-debounce-check-')
        self.addCleanup(self.temporary.cleanup)
        self.base = Path(self.temporary.name)
        self.repo = self.base / 'repo'
        (self.base / 'evidence').mkdir()
        (self.base / 'public/releases/old').mkdir(parents=True)
        (self.base / 'public/current').symlink_to('releases/old')
        (self.repo / 'dist/library').mkdir(parents=True)
        (self.repo / 'dist/library/index.html').write_text('<article data-work-slug="game"></article>')
        (self.repo / 'dist/pagefind').mkdir()
        (self.repo / 'dist/pagefind/pagefind.js').write_text('// synthetic fixture')
        self.state = self.base / 'evidence/library-publication.json'
        self.pending = self.base / 'evidence/library-pending.json'
        self.state.write_text(json.dumps({'digest': 'published'}))
        self.docs = [{'slug': 'game', 'visibility': 'public'}]
        self.patches = [patch.object(publisher, 'BASE', self.base),
                        patch.object(publisher, 'REPO', self.repo),
                        patch.object(publisher, 'STATE', self.state),
                        patch.object(publisher, 'expected_slugs', return_value={'game'})]
        for item in self.patches:
            item.start()
            self.addCleanup(item.stop)

    def tick(self, seconds, digest, build, after=None):
        responses = [(self.docs, [], digest, None), (self.docs, [], after or digest, None)]
        with patch.object(publisher.time, 'time', return_value=10000 + seconds), \
             patch.object(publisher, 'read_content', side_effect=responses), \
             patch.object(publisher, 'run_build', build):
            publisher.main()

    def test_each_minute_edit_postpones_and_publishes_only_once(self):
        with patch.object(publisher, 'run_build') as build:
            for minute in range(6):
                self.tick(minute * 60, 'edit-' + str(minute), build)
            self.tick(360, 'edit-5', build)
            self.tick(479, 'edit-5', build)
            build.assert_not_called()
            self.assertEqual(os.readlink(self.base / 'public/current'), 'releases/old')
            self.tick(480, 'edit-5', build)
            self.assertEqual(build.call_count, 1)
            self.assertEqual(json.loads(self.state.read_text())['digest'], 'edit-5')
            self.assertFalse(self.pending.exists())
            self.tick(540, 'edit-5', build)
            self.assertEqual(build.call_count, 1)

    def test_publication_keeps_recent_releases_and_the_previous_site(self):
        releases = self.base / 'public/releases'
        seeded = ['20260101T00000%dZ' % index for index in range(7)]
        for name in seeded:
            (releases / name).mkdir()
        (self.base / 'public/current').unlink()
        (self.base / 'public/current').symlink_to('releases/' + seeded[0])
        with patch.object(publisher, 'run_build') as build:
            self.tick(0, 'edit', build)
            self.tick(180, 'edit', build)
            self.assertEqual(build.call_count, 1)
        live = Path(os.readlink(self.base / 'public/current')).name
        remaining = sorted(item.name for item in releases.iterdir())
        self.assertEqual(remaining, sorted(['old', seeded[0], *seeded[3:], live]))

    def test_prune_never_removes_kept_or_unrecognised_entries(self):
        releases = self.base / 'public/releases'
        for name in ['20260101T000001Z', '20260101T000002Z', '20260101T000003Z', 'manual-backup']:
            (releases / name).mkdir()
        removed = publisher.prune_releases(releases, {'20260101T000001Z'}, keep=1)
        self.assertEqual(removed, ['20260101T000002Z'])
        self.assertEqual(sorted(item.name for item in releases.iterdir()),
                         ['20260101T000001Z', '20260101T000003Z', 'manual-backup', 'old'])

    def test_edit_during_build_restarts_full_quiet_period(self):
        with patch.object(publisher, 'run_build') as build:
            self.tick(0, 'edit-a', build)
            self.tick(180, 'edit-a', build, after='edit-b')
            self.assertEqual(os.readlink(self.base / 'public/current'), 'releases/old')
            self.assertEqual(json.loads(self.pending.read_text())['digest'], 'edit-b')
            self.tick(240, 'edit-b', build)
            self.tick(359, 'edit-b', build)
            self.assertEqual(build.call_count, 1)

    def test_failed_build_keeps_site_and_backs_off(self):
        with patch.object(publisher, 'run_build', side_effect=subprocess.CalledProcessError(1, 'synthetic-build')) as build:
            self.tick(0, 'edit-a', build)
            with self.assertRaises(subprocess.CalledProcessError):
                self.tick(180, 'edit-a', build)
            self.tick(240, 'edit-a', build)
            self.assertEqual(build.call_count, 1)
            self.assertEqual(os.readlink(self.base / 'public/current'), 'releases/old')
            self.assertEqual(json.loads(self.state.read_text())['digest'], 'published')

    def test_revert_to_published_content_cancels_pending_build(self):
        with patch.object(publisher, 'run_build') as build:
            self.tick(0, 'temporary-edit', build)
            self.assertTrue(self.pending.exists())
            self.tick(60, 'published', build)
            self.assertFalse(self.pending.exists())
            build.assert_not_called()

    def test_valid_empty_works_is_distinct_from_a_failed_api(self):
        with patch.object(publisher.urllib.request, 'urlopen', return_value=io.BytesIO(b'{"docs":[],"hasNextPage":false}')):
            self.assertEqual(publisher.read_works()[0], [])
        with patch.object(publisher.urllib.request, 'urlopen', return_value=io.BytesIO(b'{"error":"unavailable"}')):
            with self.assertRaises(ValueError):
                publisher.read_works()

    def test_last_work_removal_publishes_an_empty_library(self):
        self.docs = []
        (self.repo / 'dist/library/index.html').write_text('<p>Empty library</p>')
        with patch.object(publisher, 'expected_slugs', return_value=set()), \
             patch.object(publisher, 'run_build') as build:
            self.tick(0, 'empty-library', build)
            self.tick(180, 'empty-library', build)
            self.assertEqual(json.loads(self.state.read_text())['public_works'], 0)
            self.assertEqual(build.call_count, 1)

    def test_unlinked_article_edits_join_the_same_digest(self):
        with patch.dict(os.environ, {'CONTENT_SOURCE': 'payload', 'CONTENT_BUILD_TOKEN': 'test-build-token-at-least-32-characters'}), \
             patch.object(publisher, 'read_works', return_value=(self.docs, 'same-works')), \
             patch.object(publisher, 'read_cover_pool', return_value=None):
            def read(markdown):
                body = json.dumps({'docs': [{'id': 1, '_status': 'published', 'markdown': markdown}], 'hasNextPage': False}).encode()
                with patch.object(publisher.urllib.request, 'urlopen', return_value=io.BytesIO(body)):
                    return publisher.read_content()[2]
            self.assertNotEqual(read('original'), read('edited'))
            self.assertNotEqual(read('original'), read(''))

    def test_cover_pool_changes_and_media_replacement_join_the_content_digest(self):
        with patch.dict(os.environ, {'CONTENT_SOURCE': 'payload', 'CONTENT_BUILD_TOKEN': 'test-build-token-at-least-32-characters'}), \
             patch.object(publisher, 'read_works', return_value=(self.docs, 'same-works')):
            def read(pool):
                body = json.dumps({'docs': [], 'hasNextPage': False}).encode()
                with patch.object(publisher.urllib.request, 'urlopen', return_value=io.BytesIO(body)), \
                     patch.object(publisher, 'read_cover_pool', return_value=pool):
                    result = publisher.read_content()
                    self.assertEqual(result[3], pool)
                    return result[2]
            first = {'version': 1, 'covers': ['https://example.test/a.webp'], 'images': [{'id': 1, 'updatedAt': 'one'}]}
            replaced = {**first, 'images': [{'id': 1, 'updatedAt': 'two'}]}
            self.assertNotEqual(read(first), read(replaced))
            self.assertNotEqual(read(first), read({'version': 1, 'covers': ['/img/cover/1.webp']}))

    def test_cover_api_fails_closed_except_legacy_missing_route(self):
        error = publisher.urllib.error.HTTPError('http://localhost/api/site-covers', 404, 'Missing', None, None)
        with patch.object(publisher.urllib.request, 'urlopen', side_effect=error):
            self.assertIsNone(publisher.read_cover_pool())
        error.code = 500
        with patch.object(publisher.urllib.request, 'urlopen', side_effect=error):
            with self.assertRaises(publisher.urllib.error.HTTPError):
                publisher.read_cover_pool()
        for covers in [['javascript:alert(1)'], ['https://owner:secret@example.test/a.webp'], ['/img/cover/0.webp'],
                       ['/img/cover/../1.webp'], ['/img/other/1.webp'], ['/img/cover/1.webp?x']]:
            with patch.object(publisher.urllib.request, 'urlopen', return_value=io.BytesIO(json.dumps({'version': 1, 'covers': covers}).encode())):
                with self.assertRaises(ValueError):
                    publisher.read_cover_pool()

    def test_built_in_cover_paths_pass_whatever_their_number(self):
        pool = {'version': 1, 'covers': ['/img/cover/1.webp', '/img/cover/21.webp', '/img/cover/142.webp']}
        with patch.object(publisher.urllib.request, 'urlopen', return_value=io.BytesIO(json.dumps(pool).encode())):
            self.assertEqual(publisher.read_cover_pool(), pool)

    def test_deleted_pool_images_keep_settings_and_allow_frontend_default_fallback(self):
        pool = {'version': 1, 'covers': [], 'includeBuiltIn': False, 'mediaIds': [9], 'images': []}
        with patch.object(publisher.urllib.request, 'urlopen', return_value=io.BytesIO(json.dumps(pool).encode())):
            self.assertEqual(publisher.read_cover_pool(), pool)

    def test_cover_pool_is_frozen_for_the_production_build(self):
        pool = {'version': 1, 'covers': ['/img/cover/3.webp']}
        with patch.object(publisher, 'read_content', return_value=(self.docs, [], 'pool-change', pool)), \
             patch.object(publisher.time, 'time', return_value=10000):
            publisher.main()
        def build(*, env, output):
            content = json.loads(Path(env['CONTENT_BUILD_SNAPSHOT']).read_text())
            self.assertEqual(content['coverPool'], pool)
        with patch.object(publisher, 'read_content', return_value=(self.docs, [], 'pool-change', pool)), \
             patch.object(publisher.time, 'time', return_value=10180), \
             patch.object(publisher, 'run_build', side_effect=build):
            self.assertTrue(publisher.main())

    def test_failure_retry_starts_when_a_long_build_finishes(self):
        now = [10000.0]
        with patch.object(publisher.time, 'time', side_effect=lambda: now[0]), \
             patch.object(publisher, 'read_content', return_value=(self.docs, [], 'changed', None)):
            publisher.main()
            now[0] += 180
            def fail(*args, **kwargs):
                now[0] += 600
                raise subprocess.CalledProcessError(1, 'synthetic')
            with patch.object(publisher, 'run_build', side_effect=fail):
                with self.assertRaises(subprocess.CalledProcessError):
                    publisher.main()
            self.assertEqual(json.loads(self.pending.read_text())['retry_after_epoch'], now[0] + 300)
            self.assertFalse(list((self.base / 'evidence').glob('content-build-*.json')))

    def test_code_refresh_publishes_unchanged_content_without_a_new_quiet_period(self):
        with patch.object(publisher, 'read_content', return_value=(self.docs, [], 'published', None)), \
             patch.object(publisher, 'run_build') as build:
            self.assertTrue(publisher.main(refresh=True))
            self.assertEqual(build.call_count, 1)
            self.assertNotEqual(os.readlink(self.base / 'public/current'), 'releases/old')

    def test_deployment_and_content_timer_share_one_lock(self):
        with (self.base / 'evidence/library-publication.lock').open('a') as lock, \
             patch.object(publisher, 'read_content') as read:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.assertFalse(publisher.main(refresh=True))
            read.assert_not_called()

    def test_incomplete_deployment_stops_content_publication(self):
        (self.base / 'evidence/deployment-blocked').write_text('review required')
        with patch.object(publisher, 'read_content') as read:
            with self.assertRaisesRegex(ValueError, 'failed deployment'):
                publisher.main(refresh=True)
            read.assert_not_called()


if __name__ == '__main__':
    unittest.main()
