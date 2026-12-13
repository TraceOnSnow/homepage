# HSTS for traceonsnow.com only (HTTPS server block; never send it on port 80).
# Raised from the 1-day trial value to 1 year on 2026-12-12 (single place to change it).
# Add includeSubDomains only after every *.traceonsnow.com host is HTTPS-only
# (steamguess, nanoparty, ...). preload is effectively irreversible; decide separately.
# If HSTS is ever enabled in Cloudflare too, keep only one of the two.
add_header Strict-Transport-Security "max-age=31536000" always;
