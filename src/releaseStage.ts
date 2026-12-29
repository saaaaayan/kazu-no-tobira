// タイトル画面と地図の下の帯に出す、公開の段階。段階が変わるときは RELEASE_STAGE だけを変える。
// 試作版 → β版 → 公開（版の番号だけ）。
export type ReleaseStage = 'prototype' | 'beta' | 'released';
export const RELEASE_STAGE: ReleaseStage = 'prototype';

export const releaseStageLabel = (stage: ReleaseStage = RELEASE_STAGE) =>
  ({ prototype: '試作版', beta: 'β版', released: '' })[stage];

// ログインしていない人には、記録の保存先も添える。保存に失敗したときの知らせは、段階に関係なく出す。
export function releaseNotice(options: { account: boolean; guestSaveFailed: boolean; server?: boolean }, stage: ReleaseStage = RELEASE_STAGE) {
  const label = releaseStageLabel(stage);
  if (options.account) return label;
  const record = options.guestSaveFailed ? 'この端末では記録を保存できません' : label && (options.server
    ? '記録は端末とサーバーに保存します（名前などは取りません）' : '記録はこの端末だけに保存します');
  return [label, record].filter(Boolean).join('・');
}
