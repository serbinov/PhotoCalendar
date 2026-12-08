# Шрифты

Все шрифты — SIL Open Font License 1.1, лицензии в `public/licenses/`, подключаются
через `next/font/local` в `app/layout.tsx` и работают локально (zero-egress).

| Файл                     | Семейство (CSS/Canvas) | Лицензия                  |
| ------------------------ | ---------------------- | ------------------------- |
| `nunito-var.woff2`       | Nunito                 | `Nunito-OFL.txt`          |
| `noto-emoji.woff2`       | PCS Emoji              | `NotoEmoji-OFL.txt`       |
| `lora.woff2`             | PCS Lora               | `Lora-OFL.txt`            |
| `montserrat.woff2`       | PCS Montserrat         | `Montserrat-OFL.txt`      |
| `playfair-display.woff2` | PCS Playfair           | `PlayfairDisplay-OFL.txt` |
| `rubik.woff2`            | PCS Rubik              | `Rubik-OFL.txt`           |
| `caveat.woff2`           | PCS Caveat             | `Caveat-OFL.txt`          |

Семейства `PCS *` задаются через `declarations` у `next/font/local`, чтобы Canvas
и PDF использовали стабильные имена вместо сгенерированных Next.js. Эмодзи
рисуются `PCS Emoji` (монохромный Noto Emoji), поэтому PDF не зависит от
системного emoji-шрифта.
