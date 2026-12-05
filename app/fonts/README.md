# Шрифты

Все шрифты — SIL Open Font License 1.1, лицензии в `public/licenses/`, подключаются
через `next/font/local` в `app/layout.tsx` и работают локально (zero-egress).

| Файл                   | Семейство (CSS/Canvas) | Лицензия                  |
| ---------------------- | ---------------------- | ------------------------- |
| `nunito-var.ttf`       | Nunito                 | `Nunito-OFL.txt`          |
| `noto-emoji.ttf`       | PCS Emoji              | `NotoEmoji-OFL.txt`       |
| `lora.ttf`             | PCS Lora               | `Lora-OFL.txt`            |
| `montserrat.ttf`       | PCS Montserrat         | `Montserrat-OFL.txt`      |
| `playfair-display.ttf` | PCS Playfair           | `PlayfairDisplay-OFL.txt` |
| `rubik.ttf`            | PCS Rubik              | `Rubik-OFL.txt`           |
| `caveat.ttf`           | PCS Caveat             | `Caveat-OFL.txt`          |

Семейства `PCS *` задаются через `declarations` у `next/font/local`, чтобы Canvas
и PDF использовали стабильные имена вместо сгенерированных Next.js. Эмодзи
рисуются `PCS Emoji` (монохромный Noto Emoji), поэтому PDF не зависит от
системного emoji-шрифта.
