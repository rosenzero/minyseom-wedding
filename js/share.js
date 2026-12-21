// KakaoTalk share: instead of a bare link, guests receive a card with the parcel,
// the date and place, and two buttons (the invitation, directions).
// A pasted link only ever gets the plain og preview; this card needs the SDK, so
// the couple sends it from send.html (kept off the invitation itself).
// The JavaScript key is public by design; Kakao accepts it only from the site
// domain registered in the Kakao Developers app (https://rosenzero.github.io).
(() => {
  const KEY = 'd1ba70a9bfa80e6901c08a9f6c9947b7';
  const SITE = 'https://rosenzero.github.io/minyseom-wedding/';
  const page = { mobileWebUrl: SITE, webUrl: SITE };
  const map = { mobileWebUrl: SITE + 'map.html', webUrl: SITE + 'map.html' };

  const card = {
    // KakaoTalk shows title + description in at most 4 lines.
    title: '민영 ♥ 예섬 결혼합니다.',
    description: '소중한 발걸음으로 축복해 주세요.\n2027년 6월 19일 토요일 낮 12시\n서울가든호텔',
    // 3:4 is the tallest card KakaoTalk shows uncropped (tools/og.py makes it).
    image: 'assets/img/kakao.jpg?v=1',
    buttons: [['청첩장 보기', page], ['오시는 길', map]]
  };

  // The preview on send.html is filled from the same card, so it shows what is sent.
  const preview = document.querySelector('.preview');
  if (preview) {
    preview.querySelector('img').src = card.image;
    preview.querySelector('strong').textContent = card.title;
    preview.querySelector('p').textContent = card.description;
    preview.querySelector('nav').replaceChildren(...card.buttons.map(([title, link]) =>
      Object.assign(document.createElement('a'), { textContent: title, href: link.webUrl, target: '_blank' })));
  }

  const button = document.querySelector('.share');
  if (!button || location.protocol === 'file:') return;

  // Load the SDK after the page, so it never competes with anything else.
  function load() {
    const sdk = document.createElement('script');
    sdk.src = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js';
    sdk.integrity = 'sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj';
    sdk.crossOrigin = 'anonymous';
    sdk.onload = () => {
      if (!window.Kakao) return;
      if (!Kakao.isInitialized()) Kakao.init(KEY);
      button.hidden = false;
    };
    document.head.append(sdk);
  }
  if (document.readyState === 'complete') load();
  else addEventListener('load', load, { once: true });

  button.addEventListener('click', () => {
    Kakao.Share.sendDefault({
      objectType: 'feed',
      content: {
        title: card.title,
        description: card.description,
        imageUrl: SITE + card.image,
        imageWidth: 900,
        imageHeight: 1200,
        link: page
      },
      buttons: card.buttons.map(([title, link]) => ({ title, link }))
    });
  });
})();
