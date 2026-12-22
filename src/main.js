import { Chess } from 'chess.js';
import Peer from 'peerjs';
import { chooseChessMove } from './chess-ai.js';
import { newBackgammon, rollBackgammon, firstMoves, playBackgammon, backgammonWinner } from './backgammon.js';
import './style.css';

const app = document.querySelector('#app');
const chess = new Chess();
let page = 'home';
let selected = null;
let legalTargets = [];
let flipped = false;
let moves = [];
let mode = 'local';
let difficulty = 'Средний';
let notice = '';
let noticeTimer;
let pendingPromotion = null;
let onlinePeer=null, onlineConn=null, onlineRole=null, onlineRoom='', onlineStatus='Не подключено', onlineBusy=false, pendingUndo=null;
let gameNotice=null, gameNoticeTimer=null, lastAnnouncedPosition='';
let aiThinking=false, bgGame=null, bgSelected=null, bgKind='short';

const icons = { home:'⌂', chess:'♟', backgammon:'◈', online:'◎', profile:'◉' };
const pieceSymbols = {
  w: { k:'♔', q:'♕', r:'♖', b:'♗', n:'♘', p:'♙' },
  b: { k:'♚', q:'♛', r:'♜', b:'♝', n:'♞', p:'♟' }
};

function toast(message) {
  notice = message;
  render();
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice = ''; render(); }, 2300);
}

function shell(content) {
  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <button class="brand-mark" data-page="home" aria-label="На главную"><span class="brand-icon">D</span><span>DOUBLE<span class="brand-light">CHESS</span></span></button>
        <button class="avatar-button" data-page="profile"><span class="avatar">A</span></button>
      </header>
      <main class="main-content">${content}</main>
      <footer class="app-credit">Created by Vlad.M <span>·</span> Ярик лох</footer>
      <nav class="bottom-nav">
        <button class="nav-item ${page==='home'?'active':''}" data-page="home"><span>⌂</span><small>Главная</small></button>
        <button class="nav-item ${page==='chess'?'active':''}" data-page="chess"><span>♟</span><small>Шахматы</small></button>
        <button class="nav-item ${page==='backgammon'?'active':''}" data-page="backgammon"><span>◈</span><small>Нарды</small></button>
        <button class="nav-item ${page==='online'?'active':''}" data-page="online"><span>◎</span><small>Онлайн</small></button>
        <button class="nav-item ${page==='profile'?'active':''}" data-page="profile"><span>◉</span><small>Профиль</small></button>
      </nav>
      ${notice ? `<div class="toast">${notice}</div>` : ''}
    </div>`;
  app.querySelectorAll('[data-page]').forEach(el => el.addEventListener('click', () => navigate(el.dataset.page)));
}

function navigate(next) {
  page = next;
  selected = null;
  render();
}

function homePage() {
  return `
    <section class="hero">
      <div class="hero-glow"></div>
      <div class="eyebrow"><span class="live-dot"></span> ВАША ИГРОВАЯ ПЛАТФОРМА</div>
      <h1>Думай на ход<br><em>вперёд.</em></h1>
      <p>Две легендарные игры. Один достойный вызов.</p>
      <div class="hero-stats"><div><strong>02</strong><span>ИГРЫ</span></div><i></i><div><strong>∞</strong><span>ВОЗМОЖНОСТЕЙ</span></div></div>
    </section>
    <div class="section-heading"><div><span class="eyebrow">ВЫБЕРИ СВОЮ ИГРУ</span><h2>Игровой зал</h2></div><span class="section-count">01 / 02</span></div>
    <div class="game-grid">
      <button class="game-card chess-card" data-page="chess">
        <div class="game-art chess-art"><span>♞</span><span>♜</span><span>♛</span></div>
        <div class="game-card-copy"><span class="game-tag">СТРАТЕГИЯ</span><strong>Шахматы</strong><small>Классическая битва умов</small></div><span class="card-arrow">↗</span>
      </button>
      <button class="game-card back-card" data-page="backgammon">
        <div class="game-art back-art"><span>◒</span><span>⚄</span><span>◓</span></div>
        <div class="game-card-copy"><span class="game-tag">ТАКТИКА И УДАЧА</span><strong>Нарды</strong><small>Короткие и длинные нарды</small></div><span class="card-arrow">↗</span>
      </button>
    </div>
    <div class="section-heading compact"><div><span class="eyebrow">ТВОЙ СЛЕДУЮЩИЙ ШАГ</span><h2>Быстрый старт</h2></div></div>
    <div class="quick-actions">
      <button class="quick-card" data-page="chess"><span class="quick-icon">♟</span><span><b>Новая партия</b><small>Играть на одном устройстве</small></span><span class="chevron">›</span></button>
      <button class="quick-card" data-page="ai"><span class="quick-icon blue">♟</span><span><b>Играть против ИИ</b><small>Три уровня сложности</small></span><span class="chevron">›</span></button>
      <button class="quick-card" data-page="rewards"><span class="quick-icon gold">✦</span><span><b>Ежедневная награда</b><small>Собирай награды и достижения</small></span><span class="chevron">›</span></button>
    </div>
    <div class="notice-strip"><span>✦</span><p><b>Double Chess только начинается.</b><br>Новые режимы и функции будут появляться с обновлениями.</p></div>
  `;
}

function chessPage() {
  const board = chess.board();
  const files = flipped ? ['h','g','f','e','d','c','b','a'] : ['a','b','c','d','e','f','g','h'];
  const ranks = flipped ? [1,2,3,4,5,6,7,8] : [8,7,6,5,4,3,2,1];
  let squares = '';
  ranks.forEach((rank, ri) => files.forEach((file, fi) => {
    const square = file + rank;
    const piece = chess.get(square);
    const isLight = ((ri + fi) % 2) === 0;
    const target = legalTargets.find(m => m.to === square);
    const selectedClass = selected === square ? ' selected' : '';
    const targetClass = target ? (target.captured ? ' capture-target' : ' legal-target') : '';
    const inCheck = chess.isCheck() && piece?.type === 'k' && piece.color === chess.turn();
    squares += `<button class="square ${isLight?'light':'dark'}${selectedClass}${targetClass}${inCheck?' check-king':''}" data-square="${square}" aria-label="${square}">${inCheck?'<span class="check-wave"></span>':''}${piece ? `<span class="piece ${piece.color==='w'?'white-piece':'black-piece'}">${pieceSymbols[piece.color][piece.type]}</span>` : ''}${fi===0?'<span class="coord rank">'+rank+'</span>':''}${ri===7?'<span class="coord file">'+file+'</span>':''}</button>`;
  }));
  const turn = chess.turn() === 'w' ? 'Белые' : 'Чёрные';
  const status = chess.isCheckmate() ? 'Мат — партия завершена' : chess.isDraw() ? 'Ничья' : chess.isCheck() ? `Шах! Ход: ${turn}` : `Ход: ${turn}`;
  const history = chess.history();
  const pairs = [];
  for (let i=0;i<history.length;i+=2) pairs.push(`<div class="move-row"><span>${String(pairs.length+1).padStart(2,'0')}</span><b>${history[i]}</b><b>${history[i+1]||'—'}</b></div>`);
  return `
    <div class="page-intro"><span class="eyebrow">КЛАССИЧЕСКАЯ СТРАТЕГИЯ</span><h1>Шахматы<span class="accent-dot">.</span></h1><p>Проверь свою тактику и продумай каждый ход.</p></div>
    <div class="game-toolbar"><div class="player-chip"><span class="player-avatar">A</span><span><b>Вы</b><small>Белые фигуры</small></span></div><span class="vs">VS</span><div class="player-chip right"><span><b>${mode==='ai'?'Double AI':onlineRole?'Соперник':'Игрок 2'}</b><small>Чёрные фигуры${mode==='ai'?' · '+difficulty:''}</small></span><span class="player-avatar opponent">${mode==='ai'?'AI':'2'}</span></div></div>
    <div class="board-status"><span class="status-pulse"></span>${aiThinking?'ИИ рассчитывает ход…':status}</div> 
    ${gameNotice ? '<div class="game-result-overlay '+gameNotice.kind+'" role="status"><div class="game-result-card"><div class="result-topline"><span class="result-kicker">'+(gameNotice.kind==='mate'?'DOUBLE CHESS · ИТОГ ПАРТИИ':'DOUBLE CHESS · УГРОЗА')+'</span><span class="result-live-dot"></span></div><div class="result-emblem-wrap"><div class="result-emblem">'+(gameNotice.kind==='mate'?(gameNotice.won?'♛':'♟'):'!')+'</div><span class="result-orbit orbit-one"></span><span class="result-orbit orbit-two"></span></div><span class="eyebrow">'+(gameNotice.kind==='mate'?'МАТ · ПАРТИЯ ЗАВЕРШЕНА':'КОРОЛЬ ПОД УГРОЗОЙ')+'</span><h2>'+gameNotice.title+'</h2><p>'+gameNotice.message+'</p>'+(gameNotice.kind==='mate'?'<div class="result-divider"></div><div class="result-footer"><span>РЕЗУЛЬТАТ</span><strong>'+(gameNotice.won?'ПОБЕДА':'ЗАВЕРШЕНО')+'</strong></div><button id="close-game-result" class="result-close">Вернуться к доске</button>':'')+'</div></div>' : ''}
    <div class="board-wrap"><div class="chess-board">${squares}</div></div>
    <div class="board-controls"><button class="control-button" id="flip-board">⇅ <span>Перевернуть</span></button><button class="control-button" id="undo-move">↶ <span>${onlineConn?.open?'Запросить откат':'Назад'}</span></button><button class="control-button" id="reset-game">↻ <span>Заново</span></button></div>
    ${onlineConn?.open && pendingUndo ? ('<div class="panel undo-request-panel"><div class="undo-request-icon">↶</div><div class="undo-request-copy"><b>'+(pendingUndo.from===onlineRole?'Запрос отправлен':'Соперник предлагает откат')+'</b><p>'+(pendingUndo.from===onlineRole?'Ожидаем подтверждения второго игрока.':'Отменить последний ход и вернуть доску в предыдущее состояние?')+'</p></div>'+(pendingUndo.from!==onlineRole?'<div class="undo-actions"><button id="accept-undo" class="primary-online">Согласиться</button><button id="decline-undo" class="secondary-online">Отказаться</button></div>':'')+'</div>') : ''}
    <div class="panel move-panel"><div class="panel-heading"><b>История ходов</b><span>${history.length} ходов</span></div><div class="move-list">${pairs.length ? pairs.join('') : '<div class="empty-state">Сделайте первый ход, чтобы начать партию.</div>'}</div></div>
    <div class="helper-note">${onlineRole ? 'Сетевая партия · комната '+onlineRoom : mode==='ai'?'Игра против Double AI · сложность '+difficulty:'Локальная партия на одном устройстве'}. Выбор превращения пешки доступен по правилам FIDE.</div>
    ${pendingPromotion ? `<div class="promotion-overlay"><div class="promotion-dialog"><span class="eyebrow">ПРЕВРАЩЕНИЕ ПЕШКИ</span><h2>Выберите фигуру</h2><p>Пешка достигла последней горизонтали.</p><div class="promotion-options">${['q','r','b','n'].map(t=>`<button class="promotion-choice" data-promotion="${t}"><span class="piece ${pendingPromotion.color==='w'?'white-piece':'black-piece'}">${pieceSymbols[pendingPromotion.color][t]}</span><small>${({q:'Ферзь',r:'Ладья',b:'Слон',n:'Конь'})[t]}</small></button>`).join('')}</div></div></div>` : ''}
  `;
}

function backgammonPage(){
 if(!bgGame) return '<div class="page-intro"><span class="eyebrow">ТРАДИЦИЯ И РАСЧЁТ</span><h1>Нарды<span class="accent-dot">.</span></h1><p>Выбери вариант игры и начни партию.</p></div><div class="bg-mode-grid"><button class="bg-mode-card" data-bg-start="short"><span class="bg-mode-icon">◈</span><b>Короткие нарды</b><small>С ударами, баром и выносом шашек</small></button><button class="bg-mode-card" data-bg-start="long"><span class="bg-mode-icon">◉</span><b>Длинные нарды</b><small>Без ударов, с блокировкой пунктов</small></button></div><div class="coming-card"><span class="eyebrow">DOUBLE CHESS · BACKGAMMON</span><h2>Два классических варианта</h2><p>Броски кубиков, обязательное использование максимального числа костей, блокировка занятых пунктов, бар и вынос шашек.</p><span class="status-pill">ЛОКАЛЬНАЯ ИГРА</span></div>';
 const g=bgGame, moves=firstMoves(g), winner=backgammonWinner(g);
 const pointHtml=idx=>{const count=g.points[idx],selected=bgSelected===idx,dest=moves.some(m=>m.to===idx),stack=Math.min(Math.abs(count),5);return '<button class="bg-point '+(idx<12?'top-point':'bottom-point')+(selected?' selected':'')+(dest?' destination':'')+'" data-bg-point="'+idx+'" aria-label="Пункт '+(idx+1)+'"><span class="bg-triangle"></span><span class="bg-stack">'+Array.from({length:stack},(_,j)=>'<i class="bg-checker '+(count>0?'light-checker':'dark-checker')+'" style="--stack:'+j+'"></i>').join('')+'</span>'+(Math.abs(count)>5?'<b class="bg-count">'+Math.abs(count)+'</b>':'')+'<small>'+(idx+1)+'</small></button>';};
 const top=Array.from({length:12},(_,i)=>pointHtml(23-i)).join(''),bottom=Array.from({length:12},(_,i)=>pointHtml(i)).join('');
 return '<div class="page-intro"><span class="eyebrow">DOUBLE CHESS · BACKGAMMON</span><h1>'+(g.kind==='short'?'Короткие':'Длинные')+' нарды<span class="accent-dot">.</span></h1><p>Белые движутся к пункту 24, чёрные — к пункту 1.</p></div><div class="bg-game-info"><span class="bg-turn '+(g.turn===1?'white-turn':'black-turn')+'">'+(g.turn===1?'Ход белых':'Ход чёрных')+'</span><span>Бар: '+g.bar.w+' / '+g.bar.b+'</span><span>Выведено: '+g.off.w+' / '+g.off.b+'</span></div><div class="bg-board-shell"><div class="bg-board"><div class="bg-row">'+top+'</div><div class="bg-middle"><button id="bg-bar">BAR</button><b>'+g.bar.w+' / '+g.bar.b+'</b><button id="bg-off">СНЯТЬ</button></div><div class="bg-row">'+bottom+'</div></div></div><div class="bg-dice-row"><div class="bg-dice">'+(g.dice.length?g.dice.map(d=>'<span>'+d+'</span>').join(''):'—')+'</div><button class="primary-online" id="bg-roll" '+(g.rolled||winner?'disabled':'')+'>'+(g.rolled?'Используйте выпавшие кости':'Бросить кубики')+'</button></div><div class="bg-actions"><button class="secondary-online" id="bg-new">Новая партия</button><button class="secondary-online" id="bg-change">Сменить вариант</button></div><div class="panel"><div class="panel-heading"><b>Правила хода</b><span>'+(g.kind==='short'?'Короткие':'Длинные')+' нарды</span></div><p class="bg-help">'+(winner?'Победили '+winner+'. Все 15 шашек выведены.':!g.rolled?'Брось кубики, затем выбери свою шашку и доступный пункт назначения.':moves.length?'Доступные ходы подсвечены. Используй максимально возможное число выпавших костей.':'Нет доступных ходов — ход переходит сопернику.')+'</p></div>';
}
function aiPage(){
 return '<div class="page-intro"><span class="eyebrow">ТРЕНИРУЙ СТРАТЕГИЮ</span><h1>Игра против ИИ<span class="accent-dot">.</span></h1><p>Сыграй партию против компьютерного соперника.</p></div><div class="panel ai-setup"><div class="panel-heading"><b>Уровень сложности</b><span>Double AI</span></div><div class="ai-levels">'+['Лёгкий','Средний','Сложный'].map(x=>'<button class="ai-level '+(difficulty===x?'active':'')+'" data-ai-level="'+x+'"><b>'+x+'</b><small>'+(x==='Лёгкий'?'Быстрые базовые решения':x==='Средний'?'Тактика на несколько ответов':'Более глубокий расчёт')+'</small></button>').join('')+'</div><button class="primary-online" id="start-ai">Начать партию</button></div><div class="helper-note">Вы играете белыми. Компьютер играет чёрными. Сложность можно изменить перед новой партией.</div>';
}
function onlinePage() {
  return `
    <div class="page-intro"><span class="eyebrow">СЕТЕВАЯ ИГРА</span><h1>Онлайн<span class="accent-dot">.</span></h1><p>Создай комнату и пригласи второго игрока с другого устройства.</p></div>
    <div class="online-hero"><span class="eyebrow">СОЕДИНЕНИЕ P2P</span><h2>Играй с другом</h2><p>Первый игрок создаёт комнату и отправляет код второму. Ходы синхронизируются через интернет.</p><span class="status-pill">${onlineStatus}</span></div>
    <div class="panel online-panel"><div class="panel-heading"><b>Создать новую комнату</b><span>Вы — белые</span></div>
      <button class="primary-online" id="create-room" ${onlineBusy?'disabled':''}>Создать комнату</button>
      <div class="online-divider"><span>ИЛИ</span></div><label class="online-label" for="room-code">Код приглашения</label>
      <input id="room-code" class="room-input" maxlength="6" placeholder="Например: 482913" inputmode="numeric" autocomplete="off"/>
      <button class="secondary-online" id="join-room" ${onlineBusy?'disabled':''}>Подключиться к комнате</button>
      ${onlineRoom?'<div class="room-code-display"><small>ВАШ КОД КОМНАТЫ</small><strong>'+onlineRoom+'</strong><button id="copy-room">Скопировать код</button></div>':''}
      <div class="online-footnote">Оба устройства должны быть подключены к интернету. Не передавай код посторонним.</div></div>
    <div class="section-heading compact"><div><span class="eyebrow">СОСТОЯНИЕ СЕТИ</span><h2>Подключение</h2></div></div>
    <div class="quick-actions"><div class="quick-card"><span class="quick-icon">◎</span><span><b>${onlineConn&&onlineConn.open?'Соперник подключён':'Ожидание соперника'}</b><small>${onlineStatus}</small></span></div><button class="quick-card" id="disconnect-online"><span class="quick-icon gold">×</span><span><b>Завершить соединение</b><small>Отключиться от текущей комнаты</small></span></button></div>
  `;
}

function profilePage() {
  return `
    <div class="page-intro"><span class="eyebrow">ТВОЯ ИГРОВАЯ КАРТОЧКА</span><h1>Профиль<span class="accent-dot">.</span></h1><p>Статистика, прогресс и достижения.</p></div>
    <div class="profile-card"><div class="profile-avatar">A</div><div><span class="eyebrow">ИГРОК DOUBLE CHESS</span><h2>Аноним</h2><small>Участник с первого дня</small></div><span class="edit-mark">✎</span></div>
    <div class="stats-grid"><div class="stat-card"><strong>0</strong><small>ПОБЕД</small></div><div class="stat-card"><strong>0</strong><small>ПАРТИЙ</small></div><div class="stat-card"><strong>—</strong><small>РЕЙТИНГ</small></div></div>
    <div class="section-heading compact"><div><span class="eyebrow">ТВОЙ ПРОГРЕСС</span><h2>Разделы профиля</h2></div></div>
    <div class="quick-actions">
      <button class="quick-card" data-page="rewards"><span class="quick-icon gold">✦</span><span><b>Достижения и награды</b><small>Цели и ежедневные бонусы</small></span><span class="chevron">›</span></button>
      <button class="quick-card" data-page="rating"><span class="quick-icon blue">♛</span><span><b>Рейтинг игроков</b><small>Таблица лидеров</small></span><span class="chevron">›</span></button>
    </div>
  `;
}

function rewardsPage() {
  return `
    <div class="page-intro"><span class="eyebrow">ИГРАЙ И ОТКРЫВАЙ НОВОЕ</span><h1>Награды<span class="accent-dot">.</span></h1><p>Система достижений и ежедневных бонусов.</p></div>
    <div class="reward-feature"><span class="reward-star">✦</span><span class="eyebrow">ЕЖЕДНЕВНАЯ НАГРАДА</span><h2>Новая цель<br>каждый день.</h2><p>Заходи в игру, участвуй в партиях и собирай награды.</p><span class="status-pill">СИСТЕМА В РАЗРАБОТКЕ</span></div>
    <div class="section-heading compact"><div><span class="eyebrow">ТВОИ ЦЕЛИ</span><h2>Первые достижения</h2></div></div>
    <div class="achievement-list"><div class="achievement"><span>♟</span><div><b>Первый ход</b><small>Сделать первый ход в шахматах</small></div><em>ЗАКРЫТО</em></div><div class="achievement"><span>♜</span><div><b>Стратег</b><small>Завершить 10 партий</small></div><em>ЗАКРЫТО</em></div><div class="achievement"><span>◈</span><div><b>Игрок в нарды</b><small>Сыграть первую партию в нарды</small></div><em>ЗАКРЫТО</em></div></div>
  `;
}

function ratingPage() {
  return `
    <div class="page-intro"><span class="eyebrow">СОРЕВНУЙСЯ И РАСТИ</span><h1>Рейтинг<span class="accent-dot">.</span></h1><p>Отдельные таблицы лидеров для каждой игры.</p></div>
    <div class="rating-card"><span class="eyebrow">ГЛОБАЛЬНЫЙ РЕЙТИНГ</span><div class="rating-number">—<small> ELO</small></div><p>Рейтинговые очки появятся после запуска онлайн-матчей.</p><span class="status-pill">ОЖИДАЕТ ОНЛАЙН-СЕРВЕР</span></div>
    <div class="quick-actions"><div class="quick-card"><span class="quick-icon">♟</span><span><b>Шахматный рейтинг</b><small>Пока нет сыгранных рейтинговых матчей</small></span></div><div class="quick-card"><span class="quick-icon gold">◈</span><span><b>Рейтинг по нардам</b><small>Пока нет сыгранных рейтинговых матчей</small></span></div></div>
  `;
}

function render() {
  let content = '';
  if (page === 'home') content = homePage();
  else if (page === 'chess') content = chessPage();
  else if (page === 'backgammon') content = backgammonPage();
  else if (page === 'ai') content = aiPage();
  else if (page === 'online') content = onlinePage();
  else if (page === 'profile') content = profilePage();
  else if (page === 'rewards') content = rewardsPage();
  else if (page === 'rating') content = ratingPage();
  shell(content);
  app.querySelectorAll('[data-page]').forEach(el => el.addEventListener('click', () => navigate(el.dataset.page)));
  app.querySelector('#create-room')?.addEventListener('click', createOnlineRoom);
  app.querySelectorAll('[data-ai-level]').forEach(el=>el.addEventListener('click',()=>{difficulty=el.dataset.aiLevel;render();}));
  app.querySelector('#start-ai')?.addEventListener('click',startAIGame);
  app.querySelectorAll('[data-bg-start]').forEach(el=>el.addEventListener('click',()=>startBackgammon(el.dataset.bgStart)));
  app.querySelector('#bg-roll')?.addEventListener('click',()=>{bgGame=rollBackgammon(bgGame);bgSelected=null;render();});
  app.querySelector('#bg-new')?.addEventListener('click',()=>{bgGame=newBackgammon(bgKind);bgSelected=null;render();});
  app.querySelector('#bg-change')?.addEventListener('click',()=>{bgGame=null;bgSelected=null;render();});
  app.querySelectorAll('[data-bg-point]').forEach(el=>el.addEventListener('click',()=>onBackgammonPoint(Number(el.dataset.bgPoint))));
  app.querySelector('#bg-bar')?.addEventListener('click',()=>{if(firstMoves(bgGame).some(m=>m.from==='bar')){bgSelected='bar';render();}});
  app.querySelector('#bg-off')?.addEventListener('click',()=>{if(firstMoves(bgGame).some(m=>m.from===bgSelected&&m.to==='off')){const result=playBackgammon(bgGame,bgSelected,'off');if(result.state)bgGame=result.state;bgSelected=null;render();}});
  app.querySelector('#join-room')?.addEventListener('click', () => joinOnlineRoom(app.querySelector('#room-code')?.value || ''));
  app.querySelector('#copy-room')?.addEventListener('click', () => navigator.clipboard?.writeText(onlineRoom).then(()=>toast('Код скопирован')).catch(()=>toast('Код: '+onlineRoom)));
  app.querySelector('#disconnect-online')?.addEventListener('click', disconnectOnline);
  app.querySelectorAll('[data-promotion]').forEach(el => el.addEventListener('click', () => finishPromotion(el.dataset.promotion)));
  app.querySelectorAll('[data-square]').forEach(el => el.addEventListener('click', () => onSquare(el.dataset.square)));
  app.querySelector('#flip-board')?.addEventListener('click', () => { flipped = !flipped; render(); });
  app.querySelector('#reset-game')?.addEventListener('click', () => { chess.reset(); selected = null; aiThinking=false; gameNotice=null;lastAnnouncedPosition='';clearTimeout(gameNoticeTimer);if(onlineConn?.open) onlineConn.send({type:'reset'}); render(); });
  app.querySelector('#undo-move')?.addEventListener('click', requestUndo);
  app.querySelector('#accept-undo')?.addEventListener('click', () => respondUndo(true));
  app.querySelector('#decline-undo')?.addEventListener('click', () => respondUndo(false));
  app.querySelector('#close-game-result')?.addEventListener('click', () => { gameNotice=null; render(); });
}


function startAIGame(){mode='ai';chess.reset();selected=null;legalTargets=[];aiThinking=false;gameNotice=null;lastAnnouncedPosition='';navigate('chess');}
function startBackgammon(kind){bgKind=kind;bgGame=newBackgammon(kind);bgSelected=null;page='backgammon';render();}
function onBackgammonPoint(point){if(!bgGame?.rolled||bgGame.finished)return;const moves=firstMoves(bgGame);if(bgSelected===null){if(moves.some(m=>m.from===point)){bgSelected=point;render();}return;}const match=moves.find(m=>m.from===bgSelected&&m.to===point);if(match){const result=playBackgammon(bgGame,bgSelected,point);if(result.state)bgGame=result.state;bgSelected=null;render();return;}if(moves.some(m=>m.from===point)){bgSelected=point;render();}else{bgSelected=null;render();}}
function scheduleAIMove(){if(mode!=='ai'||chess.turn()!=='b'||chess.isGameOver()||aiThinking)return;aiThinking=true;render();setTimeout(()=>{if(mode!=='ai'||chess.turn()!=='b'){aiThinking=false;render();return;}const move=chooseChessMove(chess.fen(),difficulty);if(move){try{chess.move(move);announceGamePosition();}catch(e){toast('ИИ не смог выполнить рассчитанный ход');}}aiThinking=false;render();},180);}

function createOnlineRoom() {
  if(onlineBusy)return;
  disconnectOnline(false); onlineBusy=true; onlineStatus='Создаём комнату…'; render();
  const code=String(Math.floor(100000+Math.random()*900000));
  onlineRoom=code; onlineRole='host';
  const peer=new Peer('doublechess-'+code); onlinePeer=peer;
  peer.on('open',()=>{onlineBusy=false;onlineStatus='Комната создана. Отправьте код другу.';render();});
  peer.on('connection',conn=>attachOnlineConnection(conn,'host'));
  peer.on('error',err=>{onlineBusy=false;onlineStatus='Ошибка сети: '+(err.type||err.message);render();});
}
function joinOnlineRoom(raw) {
  const code=String(raw).replace(/\\D/g,'').slice(0,6);
  if(code.length!==6){toast('Введите шестизначный код комнаты');return;}
  if(onlineBusy)return;
  disconnectOnline(false);onlineBusy=true;onlineStatus='Подключаемся…';onlineRoom=code;onlineRole='guest';render();
  const peer=new Peer();onlinePeer=peer;
  peer.on('open',()=>{const conn=peer.connect('doublechess-'+code,{reliable:true});conn.on('open',()=>attachOnlineConnection(conn,'guest'));conn.on('error',err=>{onlineBusy=false;onlineStatus='Не удалось подключиться: '+(err.type||err.message);render();});});
  peer.on('error',err=>{onlineBusy=false;onlineStatus='Ошибка сети: '+(err.type||err.message);render();});
}
function attachOnlineConnection(conn,role) {
  mode='local';aiThinking=false;
  onlineConn=conn;onlineRole=role;onlineBusy=false;onlineStatus='Соперник подключён';
  chess.reset();flipped=role==='guest';
  conn.on('data',data=>{
    if(data?.type==='hello'&&role==='host')conn.send({type:'state',pgn:chess.pgn()});
    else if(data?.type==='state'&&typeof data.pgn==='string'){try{chess.loadPgn(data.pgn);selected=null;legalTargets=[];announceGamePosition();render();}catch(e){onlineStatus='Ошибка синхронизации партии';render();}}
    else if(data?.type==='reset'){chess.reset();pendingUndo=null;gameNotice=null;lastAnnouncedPosition='';clearTimeout(gameNoticeTimer);selected=null;legalTargets=[];render();}
    else if(data?.type==='undo-request' && !pendingUndo){pendingUndo={from:data.from};render();}
    else if(data?.type==='undo-response' && data.accepted){if(chess.undo()){pendingUndo=null;selected=null;legalTargets=[];sendOnlineState();toast('Откат согласован и выполнен');}else{pendingUndo=null;render();}}
    else if(data?.type==='undo-response' && !data.accepted){pendingUndo=null;toast('Соперник отказался от отката');}
    else if(data?.type==='undo-cancel'){pendingUndo=null;render();}
  });
  conn.on('close',()=>{onlineConn=null;onlineRole=null;onlineStatus='Соперник отключился';render();});
  conn.on('error',err=>{onlineStatus='Ошибка соединения: '+(err.type||err.message);render();});
  navigate('chess');toast('Соперник подключён');
}
function announceGamePosition(){
  const fen=chess.fen();
  if(fen===lastAnnouncedPosition)return;
  lastAnnouncedPosition=fen;
  clearTimeout(gameNoticeTimer);
  if(chess.isCheckmate()){
    const winner=chess.turn()==='w'?'b':'w';
    const won=onlineRole ? winner===(onlineRole==='host'?'w':'b') : null;
    const winnerName=winner==='w'?'Белые':'Чёрные';
    gameNotice={kind:'mate',won,title:onlineRole?(won?'ПОБЕДА!':'ПОРАЖЕНИЕ'):'МАТ! '+winnerName+' победили',message:onlineRole?(won?'Отличная партия. Вы поставили мат сопернику.':'Соперник поставил вам мат. Партия завершена.'):'Король '+(chess.turn()==='w'?'белых':'чёрных')+' не может уйти от шаха. Победитель — '+winnerName+'.'};
    render();
  }else if(chess.isCheck()){
    const checked=chess.turn()==='w'?'Белые':'Чёрные';
    const localChecked=onlineRole ? chess.turn()===(onlineRole==='host'?'w':'b') : true;
    gameNotice={kind:'check',title:'ШАХ!',message:onlineRole?(localChecked?'Ваш король под атакой. Защитите его!':'Вы объявили шах сопернику.'):'Королю стороны «'+checked+'» угрожают. Необходимо устранить шах.'};
    render();
    gameNoticeTimer=setTimeout(()=>{if(gameNotice?.kind==='check'){gameNotice=null;render();}},3200);
  }else{gameNotice=null;}
}
function sendOnlineState(){if(onlineConn?.open)onlineConn.send({type:'state',pgn:chess.pgn()});}
function requestUndo(){
  aiThinking=false;
  if(onlineConn?.open){
    if(pendingUndo){toast('Запрос на откат уже рассматривается');return;}
    if(!chess.history().length){toast('Пока нечего отменять');return;}
    pendingUndo={from:onlineRole};
    onlineConn.send({type:'undo-request',from:onlineRole});
    toast('Запрос на откат отправлен');render();return;
  }
  if(chess.undo()){if(mode==='ai'&&chess.history().length)chess.undo();selected=null;render();}
  else toast('Пока нечего отменять');
}
function respondUndo(accepted){
  if(!pendingUndo || pendingUndo.from===onlineRole || !onlineConn?.open)return;
  onlineConn.send({type:'undo-response',accepted});
  if(accepted){
    if(chess.undo()){pendingUndo=null;selected=null;legalTargets=[];sendOnlineState();toast('Откат согласован и выполнен');}
    else{pendingUndo=null;toast('Не удалось выполнить откат');}
  }else{pendingUndo=null;toast('Вы отказались от отката');}
  render();
}
function disconnectOnline(update=true){
  try{onlineConn?.close();}catch(e){} try{onlinePeer?.destroy();}catch(e){}
  onlineConn=null;onlinePeer=null;onlineRole=null;onlineRoom='';onlineBusy=false;onlineStatus='Не подключено';pendingUndo=null;
  if(update&&page==='online')render();
}

function finishPromotion(pieceType) {
  if (!pendingPromotion) return;
  chess.move({ from: pendingPromotion.from, to: pendingPromotion.to, promotion: pieceType });
  announceGamePosition();
  sendOnlineState();
  pendingPromotion = null;
  selected = null;
  legalTargets = [];
  render();
  scheduleAIMove();
}

function onSquare(square) {
  if (chess.isGameOver()) return;
  if (onlineRole && chess.turn() !== (onlineRole==='host'?'w':'b')) { toast('Сейчас ход соперника'); return; }
  if(mode==='ai'&&(chess.turn()!=='w'||aiThinking)){toast('Сейчас ход компьютера');return;}
  const piece = chess.get(square);
  if (selected) {
    const move = legalTargets.find(m => m.to === square);
    if (move) {
      try {
        const movingPiece = chess.get(selected);
        const promotes = movingPiece?.type === 'p' && (square[1] === '8' || square[1] === '1');
        if (promotes) {
          pendingPromotion = { from: selected, to: square, color: movingPiece.color };
          render();
          return;
        }
        chess.move({ from: selected, to: square });
        announceGamePosition();
        sendOnlineState();
        selected = null;
        legalTargets = [];
        render();
        scheduleAIMove();
        return;
      } catch (e) { /* invalid move: allow reselection */ }
    }
  }
  if (piece && piece.color === chess.turn()) {
    selected = square;
    legalTargets = chess.moves({ square, verbose: true });
  } else {
    selected = null;
    legalTargets = [];
  }
  render();
}

render();
