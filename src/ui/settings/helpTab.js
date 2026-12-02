import { copyTextToClipboard } from "../../core/utils.js";

const HELP_CARDS = [
  {
    title: "Даты и время",
    note: "В окне вставки можно выбрать любую дату/время — все сдвиги пересчитаются автоматически.",
    rows: [
      ["{{date}}", "Текущая дата (можно менять при вставке), формат ДД.ММ.ГГГГ"],
      ["{{date+3}} / {{date-2}}", "Сдвиг в днях от выбранной даты"],
      ['{{date("Дата выезда")}}', "Отдельная независимая дата с подписью в окне вставки"],
      ["{{date2+7}}", "Вторая независимая дата в одном шаблоне (до 9)"],
      ["{{datetoday}} / {{datetoday+3}}", "Всегда сегодняшняя дата (без редактирования при вставке)"],
      ["{{time}} / {{time+2}}", "Текущее время ЧЧ:ММ со сдвигом в часах"],
      ["{{timetoday}}", "Всегда текущее время"],
    ],
  },
  {
    title: "Профили и база данных",
    note: "Поля берутся из активной записи во вкладке «База данных» или по тегу.",
    rows: [
      ["{{name}} {{surname}} {{fullname}}", "Имя, фамилия, полное имя активного профиля"],
      ["{{email}} {{phone}} {{company}} {{position}}", "Контакты и должность активного профиля"],
      ["{{name:ivan}} / {{phone:ivan}}", "Поле конкретной записи по её тегу (люди или справочник)"],
      ["{{telegram}}", "Произвольное поле из базы данных (без указания тега — активная запись)"],
      ["{{услуга:#}}", "Выпадающий список всех значений поля при вставке"],
      ["{{товар:#g1}} и {{цена:#g1}}", "Связанный выбор: выбор одной записи заполняет все поля группы #g1"],
    ],
  },
  {
    title: "Выборки, текст и формулы",
    note: "Случайный выбор, ручной ввод при вставке и математика.",
    rows: [
      ["[[Привет|Добрый день|Здравствуйте]]", "Случайный вариант текста при каждой вставке"],
      ["{{pick:вариант 1|вариант 2}}", "Случайный вариант (функция)"],
      ['{{text}} / {{text("Комментарий")}}', "Обязательное поле свободного ввода в окне вставки"],
      ["{{calc:summa*0.2}}", "Математическое выражение (+ - * / % и скобки) с переменными"],
      ["{{upper:текст}} / {{lower:ТЕКСТ}}", "Преобразование регистра"],
    ],
  },
  {
    title: "Как вызывать шаблоны",
    note: "Работает в любых текстовых полях, textarea и rich-редакторах.",
    rows: [
      ["/тег + Пробел / Tab / Enter", "Мгновенная вставка шаблона по тегу"],
      ["/часть_тега", "Открывает меню поиска по тегу, названию и содержимому"],
      ["//", "Открывает дерево папок с шаблонами"],
      ["Ctrl+Shift+K", "Открыть меню папок в активном поле (настраивается)"],
      ["Ctrl+Shift+L", "Открыть страницу настроек (настраивается)"],
    ],
  },
];

export function renderHelpTab(target, notify) {
  target.innerHTML = "";

  const header = document.createElement("div");
  header.className = "te-section-title";
  header.innerHTML = `<span>Справка по синтаксису</span><span class="te-muted">Нажмите на любую конструкцию, чтобы скопировать</span>`;
  target.appendChild(header);

  const search = document.createElement("input");
  search.type = "search";
  search.className = "te-field";
  search.placeholder = "Поиск по справке (например: date, calc, #, //)...";
  search.style.marginBottom = "14px";
  target.appendChild(search);

  const grid = document.createElement("div");
  grid.className = "te-stack";
  target.appendChild(grid);

  function renderCards(filter) {
    grid.innerHTML = "";
    const q = String(filter || "").trim().toLowerCase();
    HELP_CARDS.forEach((card) => {
      const rows = q
        ? card.rows.filter(([code, desc]) => code.toLowerCase().includes(q) || desc.toLowerCase().includes(q))
        : card.rows;
      if (!rows.length) return;

      const el = document.createElement("div");
      el.className = "te-ref-card";
      const title = document.createElement("div");
      title.className = "te-ref-title";
      title.textContent = card.title;
      const note = document.createElement("div");
      note.className = "te-muted";
      note.style.marginBottom = "8px";
      note.textContent = card.note;
      el.appendChild(title);
      el.appendChild(note);

      rows.forEach(([code, desc]) => {
        const row = document.createElement("div");
        row.className = "te-ref-row";
        const codeEl = document.createElement("code");
        codeEl.textContent = code;
        codeEl.title = "Нажмите, чтобы скопировать";
        codeEl.addEventListener("click", () => {
          copyTextToClipboard(code);
          notify(`Скопировано: ${code}`, "ok");
        });
        const descEl = document.createElement("span");
        descEl.className = "d";
        descEl.textContent = desc;
        row.appendChild(codeEl);
        row.appendChild(descEl);
        el.appendChild(row);
      });
      grid.appendChild(el);
    });
  }

  search.addEventListener("input", () => renderCards(search.value));
  renderCards("");
}
