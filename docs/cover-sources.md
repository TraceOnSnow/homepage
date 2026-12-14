# 文章默认封面的来源

文章没有自己的封面、也没有关联作品时，从 `public/img/cover/` 里取一张；同一张图不会分给两篇文章（图够用时）。

- `1.webp`–`21.webp`：astro-koharu 主题自带。
- `22.webp` 起：媒体库里评分 85 及以上的游戏，各取一张 Steam 商店页的官方截图，裁成 800×450。版权归各游戏的开发商和发行商；权利人要求撤下时，删掉对应文件并把后面的图补到这个编号即可。

加图时把新文件接着编号放进去，并同步改两处数量：`src/lib/config/site.ts` 和 `services/payload/src/lib/built-in-covers.ts`，然后运行 `pnpm generate:lqips`。

| 文件 | 游戏 | 来源 |
| --- | --- | --- |
| 22.webp | Dark Souls: Remastered | https://store.steampowered.com/app/570940/ |
| 23.webp | ELDEN RING | https://store.steampowered.com/app/1245620/ |
| 24.webp | Dark Souls III | https://store.steampowered.com/app/374320/ |
| 25.webp | Animal Well | https://store.steampowered.com/app/813230/ |
| 26.webp | 博德之门3 | https://store.steampowered.com/app/1086940/ |
| 27.webp | Crusader Kings II | https://store.steampowered.com/app/203770/ |
| 28.webp | Tabletop Simulator | https://store.steampowered.com/app/286160/ |
| 29.webp | Öoo | https://store.steampowered.com/app/2721890/ |
| 30.webp | Hollow Knight: Silksong | https://store.steampowered.com/app/1030300/ |
| 31.webp | Crusader Kings III | https://store.steampowered.com/app/1158310/ |
| 32.webp | Rusty Lake: Roots | https://store.steampowered.com/app/532110/ |
| 33.webp | The Binding of Isaac: Rebirth | https://store.steampowered.com/app/250900/ |
| 34.webp | Black Myth: Wukong | https://store.steampowered.com/app/2358720/ |
| 35.webp | Split Fiction | https://store.steampowered.com/app/2001120/ |
| 36.webp | Kingdom Rush Frontiers | https://store.steampowered.com/app/458710/ |
| 37.webp | 幻兽帕鲁 | https://store.steampowered.com/app/1623730/ |
| 38.webp | Stellaris | https://store.steampowered.com/app/281990/ |
| 39.webp | 觅长生 | https://store.steampowered.com/app/1189490/ |
| 40.webp | Luck be a Landlord | https://store.steampowered.com/app/1404850/ |
| 41.webp | Lethal Company | https://store.steampowered.com/app/1966720/ |
| 42.webp | Slay the Spire | https://store.steampowered.com/app/646570/ |
| 43.webp | Sekiro™: Shadows Die Twice | https://store.steampowered.com/app/814380/ |
| 44.webp | Cube Escape: Paradox | https://store.steampowered.com/app/909080/ |
| 45.webp | Monument Valley | https://store.steampowered.com/app/1927720/ |
| 46.webp | AI LIMIT 无限机兵 | https://store.steampowered.com/app/2407270/ |
| 47.webp | 神界：原罪2 | https://store.steampowered.com/app/435150/ |
| 48.webp | The White Door | https://store.steampowered.com/app/1145960/ |
| 49.webp | Patrick's Parabox | https://store.steampowered.com/app/1260520/ |
| 50.webp | Europa Universalis IV | https://store.steampowered.com/app/236850/ |
| 51.webp | Underground Blossom | https://store.steampowered.com/app/2291850/ |
| 52.webp | Leap Year | https://store.steampowered.com/app/2951770/ |
| 53.webp | Monster Hunter: World | https://store.steampowered.com/app/582010/ |
| 54.webp | Portal 2 | https://store.steampowered.com/app/620/ |
| 55.webp | DARK SOULS™ II: Scholar of the First Sin | https://store.steampowered.com/app/335300/ |
| 56.webp | Tunic | https://store.steampowered.com/app/553420/ |
| 57.webp | Left 4 Dead 2 | https://store.steampowered.com/app/550/ |
| 58.webp | Hollow Knight | https://store.steampowered.com/app/367520/ |
| 59.webp | 背包乱斗：福西法的宝藏 | https://store.steampowered.com/app/2427700/ |
| 60.webp | Big Walk | https://store.steampowered.com/app/1478500/ |
| 61.webp | PICO PARK | https://store.steampowered.com/app/1509960/ |
| 62.webp | Sid Meier's Civilization V | https://store.steampowered.com/app/8930/ |
| 63.webp | Helltaker | https://store.steampowered.com/app/1289310/ |
| 64.webp | 心渊梦境 | https://store.steampowered.com/app/1701520/ |
| 65.webp | Terraria | https://store.steampowered.com/app/105600/ |
| 66.webp | 小飞船大冒险 | https://store.steampowered.com/app/1634860/ |
| 67.webp | Ori and the Blind Forest: Definitive Edition | https://store.steampowered.com/app/387290/ |
| 68.webp | Stacklands | https://store.steampowered.com/app/1948280/ |
| 69.webp | The Mr. Rabbit Magic Show | https://store.steampowered.com/app/3472550/ |
| 70.webp | Shelldiver | https://store.steampowered.com/app/3862670/ |
| 71.webp | Realm Grinder | https://store.steampowered.com/app/610080/ |
| 72.webp | The Artisan of Glimmith | https://store.steampowered.com/app/4160210/ |
| 73.webp | Samsara Room | https://store.steampowered.com/app/1281800/ |
| 74.webp | The Legend of Fancy Realm Remake | https://store.steampowered.com/app/4030150/ |
| 75.webp | MONSTER HUNTER RISE | https://store.steampowered.com/app/1446780/ |
| 76.webp | The Escapists 2 | https://store.steampowered.com/app/641990/ |
| 77.webp | Escape From Duckov | https://store.steampowered.com/app/3167020/ |
| 78.webp | FRAMED Collection | https://store.steampowered.com/app/322450/ |
| 79.webp | 艾尔登法环 黑夜君临 | https://store.steampowered.com/app/2622380/ |
| 80.webp | Ender Lilies: Quietus of the Knights | https://store.steampowered.com/app/1369630/ |
| 81.webp | Peak | https://store.steampowered.com/app/3527290/ |
| 82.webp | Dicey Dungeons | https://store.steampowered.com/app/861540/ |
| 83.webp | Hades | https://store.steampowered.com/app/1145360/ |
| 84.webp | Gunfire Reborn | https://store.steampowered.com/app/1217060/ |
| 85.webp | Move or Die | https://store.steampowered.com/app/323850/ |
| 86.webp | WUCHANG: Fallen Feathers | https://store.steampowered.com/app/2277560/ |
| 87.webp | Oxygen Not Included | https://store.steampowered.com/app/457140/ |
| 88.webp | Into the Breach | https://store.steampowered.com/app/590380/ |
| 89.webp | Yoku's Island Express | https://store.steampowered.com/app/334940/ |
| 90.webp | Servant of the Lake | https://store.steampowered.com/app/3636770/ |
| 91.webp | They Are Billions | https://store.steampowered.com/app/644930/ |
| 92.webp | Darkest Dungeon® | https://store.steampowered.com/app/262060/ |
| 93.webp | FTL: Faster Than Light | https://store.steampowered.com/app/212680/ |
| 94.webp | The Forest | https://store.steampowered.com/app/242760/ |
| 95.webp | Trine 4: The Nightmare Prince | https://store.steampowered.com/app/690640/ |
| 96.webp | Heave Ho | https://store.steampowered.com/app/905340/ |
| 97.webp | 非生物因素 | https://store.steampowered.com/app/427410/ |
| 98.webp | Pummel Party | https://store.steampowered.com/app/880940/ |
| 99.webp | Amazing Cultivation Simulator | https://store.steampowered.com/app/955900/ |
| 100.webp | Monster Train | https://store.steampowered.com/app/1102190/ |
| 101.webp | Cube Escape Collection | https://store.steampowered.com/app/1292940/ |
| 102.webp | Dorfromantik | https://store.steampowered.com/app/1455840/ |
| 103.webp | 密室逃脱模拟器 | https://store.steampowered.com/app/1435790/ |
| 104.webp | The Past Within | https://store.steampowered.com/app/1515210/ |
| 105.webp | 饥荒联机版 | https://store.steampowered.com/app/322330/ |
| 106.webp | Wo Long: Fallen Dynasty | https://store.steampowered.com/app/1448440/ |
| 107.webp | KarmaZoo | https://store.steampowered.com/app/1661630/ |
| 108.webp | Raft | https://store.steampowered.com/app/648800/ |
| 109.webp | Slay the Spire 2 | https://store.steampowered.com/app/2868840/ |
| 110.webp | Salt and Sanctuary | https://store.steampowered.com/app/283640/ |
| 111.webp | 漫野奇谭 | https://store.steampowered.com/app/763890/ |
| 112.webp | Dyson Sphere Program | https://store.steampowered.com/app/1366540/ |
| 113.webp | Sid Meier's Civilization III | https://store.steampowered.com/app/3910/ |
| 114.webp | Among Us | https://store.steampowered.com/app/945360/ |
| 115.webp | 剑星 | https://store.steampowered.com/app/3489700/ |
| 116.webp | Sid Meier's Civilization VI | https://store.steampowered.com/app/289070/ |
| 117.webp | Chinatris | https://store.steampowered.com/app/1139800/ |
| 118.webp | 冰汽时代 | https://store.steampowered.com/app/323190/ |
| 119.webp | Out There: Ω Edition | https://store.steampowered.com/app/334420/ |
| 120.webp | Rusty Lake Paradise | https://store.steampowered.com/app/744190/ |
| 121.webp | Sunless Sea | https://store.steampowered.com/app/304650/ |
| 122.webp | Against the Storm | https://store.steampowered.com/app/1336490/ |
| 123.webp | V Rising | https://store.steampowered.com/app/1604030/ |
| 124.webp | Cultist Simulator | https://store.steampowered.com/app/718670/ |
| 125.webp | No Rest for the Wicked | https://store.steampowered.com/app/1371980/ |
| 126.webp | 异形丛生：虫启天降 | https://store.steampowered.com/app/563560/ |
| 127.webp | Granblue Fantasy: Relink | https://store.steampowered.com/app/881020/ |
| 128.webp | Bloons TD 6 | https://store.steampowered.com/app/960090/ |
| 129.webp | The Riftbreaker | https://store.steampowered.com/app/780310/ |
| 130.webp | 鬼谷八荒 Tale of Immortal | https://store.steampowered.com/app/1468810/ |
| 131.webp | Core Keeper | https://store.steampowered.com/app/1621690/ |
| 132.webp | Inside the Backrooms | https://store.steampowered.com/app/1987080/ |
| 133.webp | 遗迹2 | https://store.steampowered.com/app/1282100/ |
| 134.webp | Balatro | https://store.steampowered.com/app/2379780/ |
| 135.webp | Lost Castle 2 | https://store.steampowered.com/app/2445690/ |
| 136.webp | Chained Together | https://store.steampowered.com/app/2567870/ |
| 137.webp | Dying Light | https://store.steampowered.com/app/239140/ |
| 138.webp | Kingdom Rush Origins | https://store.steampowered.com/app/816340/ |
| 139.webp | Opus Magnum | https://store.steampowered.com/app/558990/ |
| 140.webp | How to Fish | https://store.steampowered.com/app/4001890/ |
| 141.webp | This War of Mine | https://store.steampowered.com/app/282070/ |
| 142.webp | 苦痛之环 | https://store.steampowered.com/app/998740/ |
