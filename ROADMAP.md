# Orange Math — план развития

## Выпуск 1.1.0
- Главный экран в первую очередь калькулятор.
- Fn-панель с адаптацией к портретному и альбомному режимам.
- Ввод степеней, корней и логарифмов через интерактивные поля.
- Нижняя навигация по разделам.

## Следующие этапы
- Графики функций и координатная плоскость.
- Пошаговые символьные решения с проверкой ОДЗ.
- Дополнительные типы уравнений и системы.
- Геометрические построения и формульные инструменты.


## v1.2.0 — интерфейс iPad
- Компоновка калькулятора: дисплей и клавиатура в верхней зоне.
- Альбомный режим: Fn слева, история справа в нижней рабочей зоне.
- Портретный режим: Fn между дисплеем и клавиатурой.
- Увеличенная область истории и оптимизированные размеры элементов.


## v1.4.0 — Phone responsive
- Переработаны мобильные отступы и размеры калькулятора.
- Круглые клавиши адаптируются под ширину экрана.
- Fn-панель появляется над клавиатурой и ограничена высотой экрана.
- Нижняя навигация закреплена с учётом safe-area iOS.
- Отдельная компоновка для горизонтального телефона.


## v1.5.0 — iPad landscape workspace
- Display spans the full width of the upper workspace.
- Scientific keypad spans the full width below the display, replacing the former history-side column.
- History moves beneath the keypad and uses a compact horizontal list.
- Fn panel overlays the keypad area rather than displacing the main layout.
- Service worker cache version bumped to v1.5.0.


## v1.6.0
- Настройки: светлая и тёмная темы, сохранение выбора.
- Два варианта расположения панели Fn: боковая и между дисплеем и клавиатурой.
- Экранные математические клавиатуры для ввода уравнений и систем.
- Расширен справочник школьных формул: алгебра, прогрессии, тригонометрия, геометрия, вероятность.


## v1.6.1
- Исправлено реальное перемещение панели Fn: между выражением и клавиатурой либо в правую вертикальную колонку. Панель больше не позиционируется поверх клавиатуры.
- Удалён подзаголовок «Алгебра 7–11 · Offline» из шапки.


## v1.6.2
- Side Fn is a fixed-width independent panel aligned to the combined display + keypad workspace.
- Function content scrolls inside the panel; it no longer contributes intrinsic height to the calculator grid.
- Updated app and service-worker version identifiers.
