# WoW Forever

Аддоны для игрового клиента и локальные симуляторы боёв.

| Каталог | Как использовать |
| --- | --- |
| [Session Recorder](addons/session-recorder/) | Скопируй вложенную папку BGRecorder в Interface/AddOns. Для разбора записи открой review.html на своём компьютере. [Инструкция](addons/session-recorder/BGRecorder-guide.txt) |
| [Combat Lab](simulators/combat-lab/) | После клонирования открой calculator/arena-lab.html для дуэлей или calculator/warlock-lab.html для талантов чернокнижника. [Модели, команды и ограничения](simulators/combat-lab/README.md) |

## Как добавлять проекты

Каждому аддону выделяй каталог в `addons/`. Внутри держи устанавливаемую папку с одноимённым файлом `.toc`, инструкцию и сопутствующие инструменты. Для самостоятельного симулятора создай каталог в `simulators/`. Новую модель, которая использует данные и движок Combat Lab, добавляй в существующий проект.

Для клонирования со справочными материалами исходного симулятора используй `git clone --recurse-submodules https://github.com/fermiums22/wow_forever.git`. Собранные HTML-калькуляторы работают и с обычным клонированием. Личные записи игровых сессий можно хранить в локальной папке `recordings/`, которую Git игнорирует.
Для запуска тестов интерфейса перейди в `simulators/combat-lab` и установи зависимости командой `npm ci --prefix report_assets`.
