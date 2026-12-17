# MonsterUserWeb 사이트 분기

- `site/index.html`이 페이지의 기준 원본이다. `/n/`, `/j/`, `/b/`는 같은 페이지에서 각각 노벨피아·조아라·브릿G 상단 링크 하나만 표시하는 정적 진입 주소다. 기본 주소는 세 링크를 모두 표시한다.
- `site/n/index.html`, `site/j/index.html`, `site/b/index.html`은 생성 파일이므로 직접 수정하지 않는다.
- 사이트를 수정한 뒤 배포 전에 반드시 `npm run build:site`와 `npm run check:site`를 실행하여 세 분기를 원본과 동기화한다. 이후 `site/`를 GitHub Pages로 배포한다.
- 분기에서 정적 자원은 상위 폴더에서 불러오고, `#map` 등 내부 앵커는 현재 분기 주소를 유지해야 한다. SVG 내부 참조와 앵커를 깨뜨리는 `<base>` 태그를 추가하지 않는다.
