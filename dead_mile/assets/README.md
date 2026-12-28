# Ресурсы «Мёртвой мили»

Сторонние модели, текстуры и записи ниже опубликованы под [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Игра использует локальные копии с обработкой.

## Персонажи

- [MakeHuman](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md): `base.obj` (hm08), `caucasian-male-young` и `caucasian-female-young`.
- [MakeHuman System Assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html), набор CC0: `male_casualsuit05`, `male_casualsuit06`, `male_worksuit01`, `female_casualsuit01`, `shoes03`, `ponytail01`, `middleage_caucasian_male`, `young_caucasian_female`.
- [Skins 03](https://static.makehumancommunity.org/assets/assetpacks/skins03.html), набор CC0: Zombie Skin — Naim Abbassi.

`rigs.json` — геометрия в формате Three.js BufferGeometry, суставы и веса костей. Одежда подогнана по привязкам MakeHuman. Сетки упрощены с помощью meshoptimizer. У дальних зомби цвет записан в вершинах. Текстуры лиц обрезаны по UV-развёртке, одежды — тонированы.

Для игры сгенерированы три атласа материалов: `surfaces.webp` — цвет и фактура, `finish.webp` — шероховатость (G) и металличность (B), `glow.webp` — свечение. Ячейки 3×3 задаёт `Gear` в `models.js`. Панорама для отражений создаётся в `assets.js`.

## Окружение

[Poly Haven](https://polyhaven.com/license): [асфальт](https://polyhaven.com/a/asphalt_02), [грунт](https://polyhaven.com/a/dry_ground_rocks), [скалы](https://polyhaven.com/a/rock_face), [металл](https://polyhaven.com/a/rusty_metal_04), [кожа](https://polyhaven.com/a/brown_leather), [закат](https://polyhaven.com/a/qwantani_sunset). Текстуры уменьшены и преобразованы в WebP.

`district.webp` — атлас 3×2. Белая ячейка и пять текстур Poly Haven: [кирпич](https://polyhaven.com/a/broken_brick_wall), [трещины в бетоне](https://polyhaven.com/a/cracked_concrete_wall), [панели](https://polyhaven.com/a/concrete_panels), [рольставни](https://polyhaven.com/a/painted_metal_shutter), [кора](https://polyhaven.com/a/bark_brown_02).

## Звук

`night-run.mp3` — оригинальная электронная композиция для игры, 120 BPM, стерео, цикл 64 с. Бас, синтезаторы и ударные синтезированы без сторонних записей.

[Freesound](https://freesound.org/), фрагменты с выравниванием уровня и затуханием, MP3:

| Файл | Автор и запись |
|---|---|
| `death1` | [tonsil5 — Zombie Death 1](https://freesound.org/people/tonsil5/sounds/555412/) |
| `death2` | [Breviceps — Zombie dies 2](https://freesound.org/people/Breviceps/sounds/445986/) |
| `death3` | [dreggsome — zombie death](https://freesound.org/people/dreggsome/sounds/744096/) |
| `rain` | [nwkstudios — гроза в Остине, дождь по асфальту](https://freesound.org/people/nwkstudios/sounds/564464/), стерео, цикл 28 с с перекрёстным затуханием |
| `step1`–`step4` | [YannSauvin — Footsteps boots run on asphalt](https://freesound.org/people/YannSauvin/sounds/777606/) |
| `growl` | [tonsil5 — Zombie Growl 5](https://freesound.org/people/tonsil5/sounds/555417/) |
| `roar` | [angelkunev — Z-Roar 04a](https://freesound.org/people/angelkunev/sounds/560594/) |
| `rifle` | [straget — винтовка 6,5 × 55](https://freesound.org/people/straget/sounds/410552/) |
| `rifle2` | [felix.blume — Rifle gunshot, one shot](https://freesound.org/people/felix.blume/sounds/710084/) |
| `rifle3` | [cognito perceptu — M-1 carbine](https://freesound.org/people/cognito%20perceptu/sounds/46655/) |
| `shotgun` | [straget — дробовик 20-го калибра](https://freesound.org/people/straget/sounds/410551/) |
| `shotgun2`, `pump1`, `pump2` | [klangfabrik — UTS-15 Shotgun with pump action](https://freesound.org/people/klangfabrik/sounds/233044/) |
| `shotgun3` | [LilMati — Shotgun Shot 03](https://freesound.org/people/LilMati/sounds/473846/) |
| `rotor1`–`rotor5` | [FranklinRook1984 — пять выстрелов из очереди M60](https://freesound.org/people/FranklinRook1984/sounds/538302/) |
| `reload` | [DeltaCode — reload-gun](https://freesound.org/people/DeltaCode/sounds/686661/) |
| `impact` | [insanity54 — body_hit](https://freesound.org/people/insanity54/sounds/276600/) |
| `boom` | [modusmogulus — Real explosion recording](https://freesound.org/people/modusmogulus/sounds/784163/) |
| `switch` | [_sinny_ — small metal clasp](https://freesound.org/people/_sinny_/sounds/822397/) |
| `bell` | [Khrinx — Thin bell ding 2](https://freesound.org/people/Khrinx/sounds/333695/) |
| `coin` | [Rocotilos — Real Coin Drop](https://freesound.org/people/Rocotilos/sounds/343462/) |
| `warning` | [guitarguy1985 — buzzer](https://freesound.org/people/guitarguy1985/sounds/54047/) |

Дополнительные звуки собраны для игры из этих записей и синтезированных шумов:

- `sniper`, `sniper2` — [qubodup — Sniper Shot in Field 2](https://freesound.org/people/qubodup/sounds/855607/), [kyles — Lee-Enfield .303](https://freesound.org/people/kyles/sounds/450854/), короткое эхо и низкочастотный импульс.
- `grenade`, `grenade2` — `shotgun2`, цевьё, щелчок `switch` и низкочастотный импульс.
- `tesla`, `tesla2` — короткие фрагменты M60 и треск электрического разряда.
- `barrel` — `boom`, `rifle2`, `switch`, ударная волна и шум разлетающегося металла.
