# 풀버전 표지 이미지 정리 — 2026-12-17

내장 image_gen 편집 모드 사용. 사용자가 첨부한 1280×720 풀버전 표지 기준으로 금색 문양과 앞뒤 그림을 별도 PNG로 재구성·복원했다. 글자에 가려져 있던 영역은 생성 복원이며, 원본 픽셀의 단순 잘라내기나 인쇄용 원본 추출이 아니다. 첨부 원본과 기존 표지 자산은 보존했다. 앞뒤 그림은 저장용이며 사이트의 기존 표지 삽화는 바꾸지 않았다. 사이트 대표 아이콘만 금색 문양으로 교체했다.

공유폴더: `/mnt/shared-hdd/공유폴더/몬스터 유저/표지 이미지_글자없음/`

파일:
- `아이콘_금색달토끼_투명.png` → `site/assets/monster-user-emblem-gold.png`
- `앞표지_이미지만.png` → `site/assets/monster-user-front-art-clean.png`
- `뒷표지_이미지만.png` → `site/assets/monster-user-back-art-clean.png`

Muse Spark (muse-spark-1.3-contributor) 한 번의 격리 HTML 편집으로 favicon/apple-touch-icon/header의 URL 세 곳만 수정. 총괄이 diff와 이미지 실제 결과를 검사하고 복사 파일 전체 읽기 해시 및 공개 로딩을 검증.

## 편집 프롬프트

### gold-emblem

Use case: background-extraction. Edit target: attached full-wrap Monster User book cover. Extract ONLY the tiny gold moon-and-rabbit emblem at the BOTTOM OF THE CENTRAL SPINE, around x=639 y=672 in this 1280x720 image. NOT the silver full moon at upper right, NOT the foreground rabbit character's face. The exact emblem is a simple antique gold crescent opening toward upper right, cradling a stylized rabbit HEAD profile with two long ears, small eye, round face. Enlarge and cleanly reconstruct this exact tiny existing emblem faithfully as one standalone square PNG, high resolution, crisp simple silhouette and original warm gold texture. No circle badge, no other ornament, no lettering, no body, no added stars. Preserve its original orientation, proportions and negative spaces. Center emblem with modest 10 percent transparent margin. Outside gold mark and inside cutout negative spaces must be truly transparent alpha, no dark navy field, no white field, no checkerboard painted in. Output just the isolated original gold emblem.

### front-art

Use case: precise-object-edit. Edit target is the RIGHT-HAND FRONT PANEL ONLY of the attached full-wrap Monster User cover. Produce a standalone portrait FRONT COVER ART PNG, cropping away the entire back cover and spine. Front panel is approximately x=681..1279 y=0..719 in the 1280x720 source; use that exact composition/aspect about 5:6. Remove ALL title lettering, subtitle, decorative typography flourishes and all thin vertical trim/guide lines. Inpaint the removed typography with seamless continuation of the SAME dark starry night sky and forest. Preserve the actual white rabbit riding the great white wolf, their exact faces, anatomy, clothing, red scarf, poses, the wolf's scar, the silver moon upper right, stone ruins, grass, background hidden red eyes and painterly moonlit navy/silver palette. Do not change character design or add objects. Keep exactly the same scene framing; don't crop off wolf or rabbit ears. Output ONLY the front artwork, edge to edge opaque image. No text, no box, no barcode, no logo, no spine, no mockup, no new frame.

### back-art

Use case: precise-object-edit. Edit target is the LEFT-HAND BACK PANEL ONLY of the attached full-wrap Monster User cover, approximately x=0..598 y=0..719 in the 1280x720 source. Produce a standalone portrait BACK COVER ART PNG with that exact landscape composition/aspect about 5:6. Remove the ENTIRE large dark promotional text rectangle in the center, its ornate gold border and ALL lettering. Remove barcode, white barcode rectangle, publisher/author/price text and ALL thin vertical trim/guide lines. Seamlessly reconstruct the obscured natural scenery behind the removed box and barcode: continuation of existing starry blue night sky, distant mountain and deep forest valley, river/stone path and the existing stone arch ruin at lower left. Faithfully preserve the unchanged existing background scenery, framing and muted navy, silver moonlight, forest-green palette of this exact cover. No new characters, no extra rabbit, no new buildings or decorative motifs. Exclude central book spine and front panel entirely. Output ONLY one edge-to-edge opaque back-cover landscape illustration in portrait format. Absolutely no text, logo, box, border, barcode, spine or mockup.

### 금색 문양 후속 정리

Precise cleanup of Image 1 gold moon/rabbit emblem. Image 2 is original source full book wrap, whose tiny central spine BOTTOM emblem is the target. Preserve Image 1 overall crescent outline, rabbit head and long ears, facing right, warm gold color, scale and centered square composition. REMOVE all invented floral/vine/scrollwork decoration from crescent surface; original source crescent is plain gold with only a few subtle round crater-like dots. Make this a simple elegant gold crescent cradling the rabbit head as seen in Image 2, faithful to that existing book mark. Clean alpha edge and all disconnected glitter/dust speckles. Preserve truly transparent background and negative spaces. No extra motifs, no text, no surrounding badge, no added star. Output one standalone clean transparent PNG.

