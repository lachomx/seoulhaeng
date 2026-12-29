// Sample data for ?db=test: a fake „Koreanisch-Lernplan“ folder with due cards in both directions.
// Never touches the real account.
const DAY = 86400000;

export function testState() {
  const now = Date.now();
  const nodes = {
    f1: { id: 'f1', type: 'folder', name: 'Koreanisch-Lernplan', parentId: null },
    d0: { id: 'd0', type: 'deck', name: '0. Häufige Wörter', parentId: 'f1' },
    d9: { id: 'd9', type: 'deck', name: '9. Sprechen: Bei der Familie', parentId: 'f1' },
    fu: { id: 'fu', type: 'folder', name: 'Uni', parentId: null },
    du: { id: 'du', type: 'deck', name: 'Diagnostik', parentId: 'fu' },
    d11: { id: 'd11', type: 'deck', name: '11. Grammatik Yonsei 3', parentId: 'f1' },
  };
  // grammar cards in the layout of the real decks (29.12.2026): one new pattern and three to review, so station 문법 can be tested
  const gram = [
    ['-는 대로', '집에 도착하는 대로 전화할게요.', 'sobald, direkt nachdem', 'Sobald ich zu Hause bin, rufe ich an.', 'V-는 대로', 'new'],
    ['-기는 하다', '한국어가 어렵기는 한데 재미있어요.', 'Es stimmt zwar, dass … (aber …)', 'Koreanisch ist zwar schwer, aber es macht Spaß.', 'V/A-기는 하다', 0],
    ['-다고 하던데', '그 식당이 맛있다고 하던데 오늘 저녁에 가 볼까요?', 'Gehörtes weitergeben + Vorschlag', 'Das Restaurant soll gut sein – wollen wir heute Abend hingehen?', 'V/A-다고 하던데', 1],
    ['-다니', '벌써 12월이라니 시간이 정말 빠르네요.', 'Erstaunen über etwas Gehörtes', 'Schon Dezember, die Zeit vergeht wirklich schnell.', 'V/A-다니', 2],
  ];
  const rows = [
    ['d0', '<div><b>팔다</b><br>이 가게에서는 중고 책도 팔아요.</div>', '<div><b>verkaufen</b><br><i>In diesem Laden werden auch gebrauchte Bücher verkauft.</i></div>'],
    ['d0', '<div><b>차례</b><br>이제 제 차례예요.</div>', '<div><b>Reihe, Reihenfolge; an der Reihe sein</b><br><i>Jetzt bin ich an der Reihe.</i></div>'],
    ['d0', '<b>시간</b><br>시간이 없어요.', 'Zeit<br>Ich habe keine Zeit.'],
    ['d0', '비싸다', 'teuer sein'],
    ['d0', '친구', 'Freund, Freundin'],
    ['d0', '주문하다', 'bestellen'],
    ['d9', 'Schön, Sie kennenzulernen. Ich bin Aron.', '만나서 반갑습니다. 저는 아론이에요.'],
    ['d9', 'Das Essen ist wirklich lecker.', '음식이 정말 맛있어요.'],
    ['d9', 'Ich lerne seit November Koreanisch.', '11월부터 한국어를 배우고 있어요.'],
    ['du', 'Was ist Reliabilität?', 'Messgenauigkeit eines Tests'],
  ];
  const cards = {};
  rows.forEach(([deckId, front, back], i) => {
    const id = 'c' + i;
    cards[id] = {
      id, deckId, front, back,
      state: i === 5 ? 'new' : 'review', due: i === 5 ? 0 : now - (i % 3) * DAY, ivl: 2 + i, level: 1 + (i % 3),
      goods: 0, climbed: true, step: 0, reps: 3, lapses: 0, createdAt: now - 30 * DAY, updatedAt: now - 2 * DAY,
    };
  });
  gram.forEach(([pat, ex, de, tr, forms, level], i) => {
    const id = 'g' + i;
    const isNew = level === 'new';
    cards[id] = {
      id, deckId: 'd11', front: `<div><b>${pat}</b><br>${ex}</div>`, back: `<div><b>${de}</b><br><i>${tr}</i><br><font color="#888888">${forms}</font></div>`,
      state: isNew ? 'new' : 'review', due: isNew ? 0 : now - DAY, ivl: isNew ? 0 : [1, 2, 4][level], level: isNew ? 0 : level,
      goods: 0, climbed: false, step: 0, reps: isNew ? 0 : 2, lapses: 0, createdAt: now - (20 - i) * DAY, updatedAt: now - 2 * DAY,
    };
  });
  return { nodes, cards };
}
