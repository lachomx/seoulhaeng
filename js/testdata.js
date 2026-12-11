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
  };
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
  return { nodes, cards };
}
