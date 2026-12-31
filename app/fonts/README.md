# Шрифты

Все шрифты — SIL Open Font License 1.1, лицензии в `public/licenses/`, подключаются
через `next/font/local` в `app/layout.tsx` и работают локально (zero-egress).

| Файл                     | Семейство (CSS/Canvas) | Лицензия                  |
| ------------------------ | ---------------------- | ------------------------- |
| `nunito-var.woff2`       | Nunito                 | `Nunito-OFL.txt`          |
| `raleway.woff2`          | Raleway                | `Raleway-OFL.txt`         |
| `spline-sans-mono.woff2` | PCS Spline Mono        | `SplineSansMono-OFL.txt`  |
| `noto-emoji.woff2`       | PCS Emoji              | `NotoEmoji-OFL.txt`       |
| `lora.woff2`             | PCS Lora               | `Lora-OFL.txt`            |
| `montserrat.woff2`       | PCS Montserrat         | `Montserrat-OFL.txt`      |
| `playfair-display.woff2` | PCS Playfair           | `PlayfairDisplay-OFL.txt` |
| `rubik.woff2`            | PCS Rubik              | `Rubik-OFL.txt`           |
| `caveat.woff2`           | PCS Caveat             | `Caveat-OFL.txt`          |
| `digits-sans.woff2`      | PCS Digits Sans        | `Raleway-OFL.txt`         |
| `digits-display.woff2`   | PCS Digits Display     | `PlayfairDisplay-OFL.txt` |
| `digits-serif.woff2`     | PCS Digits Serif       | `Lora-OFL.txt`            |

`PCS Digits *` — только цифры одной высоты для Raleway, Playfair и Georgia: у них самих
3, 4, 5, 7, 9 свисают под строку, а Canvas не умеет `font-variant-numeric`. Подставляет
`withEvenDigits`, собирает `scripts/lining-digits.py`.

Семейства `PCS *` задаются через `declarations` у `next/font/local`, чтобы Canvas
и PDF использовали стабильные имена вместо сгенерированных Next.js. Эмодзи
рисуются `PCS Emoji` (монохромный Noto Emoji), поэтому PDF не зависит от
системного emoji-шрифта.

Для текста техзадания (второй PDF для типографии) из Rubik собраны два статичных TTF в
`core/export/spec/fonts/`: `scripts/spec-fonts.py`.
