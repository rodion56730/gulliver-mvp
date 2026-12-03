const root = document.querySelector('#app');
const number = new Intl.NumberFormat('ru-RU');
const money = value => number.format(value) + ' ₽';
const status = {ok:'Подходит по проверенным условиям', ask:'Нужно уточнить', stop:'Есть ограничение'};
let demo;
let editedDemo;
let requestPreviewComplete = false;

const fields = [
  ['format','Формат заведения',['Кофе и напитки навынос']],
  ['city','Город',['Москва']],
  ['rent','Максимальная аренда в месяц, ₽',0],
  ['minArea','Минимальная площадь, м²',0],
  ['maxArea','Максимальная площадь, м²',0],
  ['power','Минимальная мощность, кВт',0],
  ['water','Вода и слив',['Обязательны','Не обязательны']],
  ['sign','Разрешение на вывеску',['Обязательно','Не обязательно']],
  ['setup','Максимальный бюджет подготовки, ₽',0],
  ['days','Рабочих дней в месяц',1],
  ['expenses','Прочие постоянные расходы в месяц, ₽',0],
  ['margin','Остаётся с одного заказа, ₽',0.01],
];

const safe = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const statusIcons = {ok:'status-check.svg', ask:'status-question.svg', stop:'status-attention.svg'};
const badge = (text, type) => {
  const icon = statusIcons[type];
  return '<span class="badge ' + type + '">' +
    (icon ? '<img src="./' + icon + '" alt="" width="18" height="18">' : '') +
    safe(text) + '</span>';
};
const link = (href, label, secondary = false) => '<a class="button' + (secondary ? ' secondary' : '') + '" href="#' + href + '">' + label + '</a>';

function assess(profile, object) {
  const criteria = [
    {label:'Аренда с платежами', wanted:profile.rent == null ? null : 'До ' + money(profile.rent), value:object.rent, display:money, pass:value => value <= profile.rent, fail:'Аренда с платежами выше лимита.', question:'Какова аренда с обязательными платежами?'},
    {label:'Площадь', wanted:profile.minArea == null || profile.maxArea == null ? null : profile.minArea + '–' + profile.maxArea + ' м²', value:object.area, display:value => value + ' м²', pass:value => value >= profile.minArea && value <= profile.maxArea, fail:'Площадь вне заданного диапазона.', question:'Какова площадь помещения?'},
    {label:'Мощность', wanted:profile.power == null ? null : 'От ' + profile.power + ' кВт', value:object.power, display:value => value + ' кВт', pass:value => value >= profile.power, fail:'Мощность ниже требуемой.', question:'Какая мощность выделена на помещение?'},
    {label:'Вода и слив', wanted:profile.water === 'yes' ? 'Обязательны' : null, value:object.water, display:value => value ? 'Есть' : 'Нет', pass:value => value, fail:'В помещении нет воды или слива.', question:'Есть ли вода и слив в помещении?'},
    {label:'Вывеска', wanted:profile.sign === 'yes' ? 'Нужно разрешение' : null, value:object.sign, display:value => value ? 'Разрешена' : 'Запрещена', pass:value => value, fail:'Размещение вывески запрещено.', question:'Можно ли разместить вывеску?'},
    {label:'Подготовка помещения', wanted:profile.setup == null ? null : 'До ' + money(profile.setup), value:object.setup, display:money, pass:value => value <= profile.setup, fail:'Подготовка дороже лимита.', question:'Каковы расходы на ремонт, оборудование и обустройство?'},
    {label:'Видимость входа', wanted:null, context:'Наблюдение с улицы', value:object.visibility, display:String},
    {label:'Конкуренты рядом', wanted:null, context:'Заведения того же формата', value:object.competition, display:String},
  ].map(criterion => ({
    ...criterion,
    result:criterion.wanted == null ? 'neutral' : criterion.value == null ? 'ask' : criterion.pass(criterion.value) ? 'ok' : 'stop',
  }));
  const restrictions = criteria.filter(criterion => criterion.result === 'stop');
  const unknown = criteria.filter(criterion => criterion.result === 'ask');
  const orders = object.rent != null && profile.expenses != null && profile.days > 0 && profile.margin > 0
    ? Math.ceil((object.rent + profile.expenses) / (profile.days * profile.margin)) : null;
  return {criteria, restrictions, unknown, orders, result:restrictions.length ? 'stop' : unknown.length ? 'ask' : 'ok'};
}

function home() {
  root.innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <p class="scope">Кофе и напитки навынос в Москве</p>
        <h1>Сравните помещения для следующей точки</h1>
        <p class="lead">Проверьте аренду, мощность и затраты на подготовку. Узнайте, что стоит уточнить у арендодателя до переговоров.</p>
        <div class="actions">${link('request','Оценить помещение')}${link('demo','Попробовать демо',true)}</div>
      </div>
      <aside class="preview" aria-labelledby="sample-title">
        <div class="sheet-heading">
          <div><p class="caption">Фрагмент отчёта</p><h2 id="sample-title">Объект Б</h2></div>
          ${badge('Демо','neutral')}
        </div>
        <div class="scan-figure">
          <img src="./robot-scan.svg" alt="" width="800" height="690">
        </div>
        <div class="inspection">
          <div class="row"><span>Аренда с платежами</span><strong>110 000 ₽ / мес.</strong></div>
          <div class="row"><span>Выделенная мощность</span><span>Нужно уточнить</span></div>
          <div class="row"><span>Разрешение на вывеску</span><span>Нужно уточнить</span></div>
        </div>
        <a class="report-link" href="#sample">Посмотреть пример отчёта</a>
      </aside>
    </section>
`;
}

function field(key, label, kind, value, options = {}) {
  const id = 'input-' + key;
  const attributes = ' id="' + id + '" name="' + key + '" aria-describedby="' + id + '-error"' +
    (options.required ? ' required' : '');
  const control = Array.isArray(kind)
    ? '<select' + attributes + '>' + (kind.length > 1 && !options.required ? '<option value="">Уточняется</option>' : '') +
      kind.map((option, i) => {
        const optionValue = kind.length === 1 ? option : i === 0 ? 'yes' : 'no';
        return '<option value="' + safe(optionValue) + '"' + (value === optionValue ? ' selected' : '') + '>' + safe(option) + '</option>';
      }).join('') + '</select>'
    : '<input' + attributes + ' type="' + (typeof kind === 'number' ? 'number' : kind) + '"' +
      (typeof kind === 'number' ? ' min="' + kind + '" step="' + (key === 'days' ? '1" max="31' : 'any') + '"' : ' maxlength="' + (kind === 'email' ? 254 : 500) + '"') +
      ' value="' + safe(value) + '">';
  return '<div class="field"><label for="' + id + '">' + label + '</label>' + control +
    '<span class="error" id="' + id + '-error"></span></div>';
}

function requestPage() {
  requestPreviewComplete = false;
  root.innerHTML = `
    <section class="screen form">
      <p class="caption">Демо-заявка</p>
      <h1 tabindex="-1">Оценить помещение</h1>
      <p class="lead">Вставьте ссылку на объявление Циан и укажите email для отчёта.</p>
      <form class="panel request-form" novalidate>
        ${field('cian','Ссылка на объявление Циан','url','',{required:true})}
        ${field('email','Email для отчёта','email','',{required:true})}
        <p class="caption">В демо можно указать тестовый email. Данные не отправляются.</p>
        <div class="actions"><button type="submit" class="button">Запросить отчёт</button></div>
      </form>
    </section>
  `;
  const form = root.querySelector('form');
  const cian = form.elements.namedItem('cian');
  const email = form.elements.namedItem('email');
  cian.placeholder = 'https://www.cian.ru/…';
  email.placeholder = 'name@example.com';
  email.autocomplete = 'email';
  form.addEventListener('submit', event => {
    event.preventDefault();
    let listing;
    try {
      listing = new URL(cian.value.trim());
    } catch {
      listing = null;
    }
    const validListing = listing?.protocol === 'https:' &&
      (listing.hostname === 'cian.ru' || listing.hostname.endsWith('.cian.ru')) &&
      listing.pathname !== '/' && !listing.username && !listing.password;
    const checks = [
      [cian, validListing ? '' : 'Введите полную HTTPS-ссылку на объявление Циан.'],
      [email, email.validity.valid ? '' : 'Укажите email, например name@example.com.'],
    ];
    for (const [input, message] of checks) {
      input.setAttribute('aria-invalid', String(Boolean(message)));
      document.getElementById(input.id + '-error').textContent = message;
    }
    const firstError = checks.find(([,message]) => message);
    if (firstError) {
      firstError[0].focus();
      return;
    }
    requestPreviewComplete = true;
    location.hash = 'request-preview';
  });
}

function requestPreviewPage() {
  if (!requestPreviewComplete) {
    requestPage();
    return;
  }
  root.innerHTML = `
    <section class="screen form">
      <p class="caption">Демо-заявка</p>
      <h1 tabindex="-1">Ожидайте отчёт на почте</h1>
      <p class="lead">Так выглядит подтверждение в пилоте. В демо заявка не отправляется и письмо не придёт.</p>
      <div class="actions">${link('sample','Увидеть демо-отчёт')}</div>
    </section>
  `;
  root.querySelector('h1').focus({preventScroll:true});
}

function formPage() {
  const values = editedDemo;
  const assessmentFields = fields.slice(0,9).map(([key,label,kind]) => field(key,label,kind,values[key],{required:true}));
  const economicsFields = fields.slice(9).map(([key,label,kind]) => field(key,label,kind,values[key]));
  root.innerHTML = `
    <section class="screen">
      <p class="caption">Учебные объекты</p>
      <h1>Требования к помещению</h1>
      <p class="lead">Измените вводные и сравните три учебных объекта.</p>
      <form class="form" novalidate>
        <section class="panel"><h2>Формат и помещение</h2><div class="fields">${assessmentFields.join('')}</div></section>
        <section class="panel"><h2>Данные для безубыточности</h2><p class="caption">По желанию. Укажите остаток с заказа после переменных расходов.</p><div class="fields">${economicsFields.join('')}</div></section>
        <div class="actions">
          <button class="button" type="submit">Сравнить помещения</button>
          <button class="button secondary" type="button" id="reset-profile">Вернуть учебный профиль</button>
        </div>
      </form>
    </section>`;
  const form = root.querySelector('form');
  const track = () => {
    for (const input of form.querySelectorAll('input,select')) {
      values[input.name] = input.value === '' ? null : input.type === 'number' ? Number(input.value) : input.value;
    }
  };
  form.addEventListener('input', track);
  form.addEventListener('submit', event => {
    event.preventDefault();
    track();
    let firstError;
    for (const input of form.querySelectorAll('input,select')) {
      let error = input.validationMessage;
      if (input.required && !String(input.value).trim()) error = 'Заполните это поле.';
      if (input.name === 'maxArea' && values.minArea != null && values.maxArea != null && values.maxArea < values.minArea) error = 'Максимальная площадь меньше минимальной.';
      document.getElementById(input.id + '-error').textContent = error;
      input.setAttribute('aria-invalid', String(Boolean(error)));
      if (error && !firstError) firstError = input;
    }
    if (firstError) {
      firstError.focus();
      return;
    }
    location.hash = 'compare';
  });
  document.getElementById('reset-profile')?.addEventListener('click', () => {
    editedDemo = {...demo.profile};
    formPage();
  });
}

function locationAndPhotos(object, index) {
  if (!object.map) return '';
  const {district, x, y} = object.map;
  const stripId = "room-photos-" + index;
  const photos = (object.photos ?? []).filter(({file}) => /^[a-z0-9][a-z0-9-]*\.(jpg|jpeg|png|webp)$/i.test(file));
  return `
    <section class="object-media">
      <h4>На карте Москвы</h4>
      <figure class="district-map">
        <div class="city-scheme" aria-hidden="true">
          <img src="./photos/moscow-map.png" width="1080" height="512" alt="">
          <span class="map-pin" style="--map-x:${x}%;--map-y:${y * 280 / 260}%"></span>
        </div>
        <figcaption><strong>${safe(district)}</strong><small>Примерное расположение учебного объекта</small></figcaption>
      </figure>
      <div class="photo-heading">
        <h4 id="${stripId}-title">Фото помещения</h4>
        ${photos.length > 1 ? `<div class="photo-controls">
          <button type="button" class="photo-step" data-photo-step="-1" aria-controls="${stripId}" aria-label="Предыдущее фото" disabled>‹</button>
          <button type="button" class="photo-step" data-photo-step="1" aria-controls="${stripId}" aria-label="Следующее фото">›</button>
        </div>` : ''}
      </div>
      ${photos.length ? `<ul class="room-photos" id="${stripId}" aria-labelledby="${stripId}-title" tabindex="0">${photos.map(({file, label}) => `
        <li><figure><a href="./photos/${safe(file)}" target="_blank" rel="noopener" aria-label="Открыть фото: ${safe(label)}">
          <img src="./photos/${safe(file)}" alt="${safe(label)}" loading="lazy">
        </a></figure></li>`).join('')}</ul>`
        : '<p class="photo-empty">Фото пока не добавлены</p>'}
    </section>`;
}

function resultPage(sample) {
  const profile = sample ? demo.profile : editedDemo;
  const results = demo.objects.map(object => ({object, report: assess(profile, object)}));
  root.innerHTML = `
    <section class="screen">
      <p class="caption">Учебные данные</p>
      <h1>${sample ? 'Пример отчёта' : 'Сравнение помещений'}</h1>
      <p class="lead">${safe(profile.format)}, ${safe(profile.city)}</p>
      <nav class="mobile-comparison" aria-label="Быстрое сравнение объектов">
        ${results.map(({object, report}, index) => `<button type="button" class="comparison-row" data-object="object-${index}">
          <strong>${safe(object.name)}</strong>
          <span>${badge(status[report.result], report.result)}
            ${report.orders == null ? '' : '<small>' + number.format(report.orders) + ' зак. / день</small>'}
          </span>
        </button>`).join('')}
      </nav>
      <div class="cards">${results.map(({object, report}, index) => {
        const reasons = [...report.restrictions.map(item => item.fail), ...report.unknown.map(item => item.question)];
        return `<article class="card" id="object-${index}" tabindex="-1">
          <div class="card-overview">
            <h3>${safe(object.name)}</h3><p class="caption">${safe(object.location)}</p>
            ${badge(status[report.result],report.result)}
            <p class="metric">${report.orders == null ? 'Нужны данные для расчёта' : number.format(report.orders) + ' зак. / день'}</p>
            <p class="caption">Порог покрытия текущих расходов</p>
            ${reasons.length ? '<ul>' + reasons.map(reason => '<li>' + safe(reason) + '</li>').join('') + '</ul>' : '<p>Обязательные требования выполнены.</p>'}
            <details class="criteria"${sample ? ' open' : ''}>
              <summary>Пояснения по объекту</summary>
              <dl>${report.criteria.map(item => `<dt>${safe(item.label)}</dt><dd>
                ${safe(item.value == null ? 'Уточнить' : item.display(item.value))}<br>
                <span class="caption">Требование: ${safe(item.wanted ?? item.context ?? 'Не обязательно')}<br>Учебные данные · ${safe(demo.checked)}</span>
              </dd>`).join('')}</dl>
            </details>
          </div>
          ${locationAndPhotos(object, index)}
        </article>`;
      }).join('')}</div>
      <p class="caption result-actions">Подготовка включает ремонт, оборудование и обустройство. Эти разовые расходы показаны отдельно от порога покрытия текущих расходов.</p>
      <div class="actions result-actions">${sample ? link('demo','Попробовать демо') : link('demo','Изменить требования')}</div>
    </section>`;
  for (const controls of root.querySelectorAll('.photo-controls')) {
    const [previous, next] = controls.querySelectorAll('button');
    const strip = document.getElementById(next.getAttribute('aria-controls'));
    const updateButtons = () => {
      previous.disabled = strip.scrollLeft <= 4;
      next.disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
    };
    strip.addEventListener('scroll', updateButtons, {passive:true});
    controls.addEventListener('click', event => {
      const button = event.target.closest('button[data-photo-step]');
      if (!button) return;
      const [first, second] = strip.children;
      const step = second.offsetLeft - first.offsetLeft;
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      strip.scrollBy({left:step * Number(button.dataset.photoStep), behavior});
    });
    updateButtons();
  }
  root.querySelector('.mobile-comparison').addEventListener('click', event => {
    const button = event.target.closest('button[data-object]');
    if (!button) return;
    const card = document.getElementById(button.dataset.object);
    card.focus({preventScroll:true});
    card.scrollIntoView({block:'start'});
  });
}

async function render() {
  try {
    const route = location.hash.slice(1);
    if (['demo','sample','compare'].includes(route) && !demo) {
      root.innerHTML = '<p class="screen" role="status">Загружаем учебные данные…</p>';
      const response = await fetch('./gulliver-demo.json');
      if (!response.ok) throw new Error('Не удалось загрузить учебные данные.');
      demo = await response.json();
      editedDemo = {...demo.profile};
      if (location.hash.slice(1) !== route) return;
    }
    switch (route) {
      case 'request': requestPage(); break;
      case 'request-preview': requestPreviewPage(); break;
      case 'demo': formPage(); break;
      case 'compare': resultPage(false); break;
      case 'sample': resultPage(true); break;
      default: home();
    }
    window.scrollTo(0,0);
  } catch {
    root.innerHTML = '<section class="screen"><h1>Учебные данные недоступны</h1><p>Обновите страницу, чтобы повторить загрузку.</p>' + link('home','На главную',true) + '</section>';
  }
}

window.addEventListener('hashchange',render);
render();
