// Hosted administrator-only styles. Never applied to embedded game previews.
export const adminAdventureTheme = String.raw`
.kazu-admin-shell {
  --admin-bg:#06152d; --admin-panel:#0b2546; --admin-gold:#eacb7e; --admin-ink:#f9f3df; --admin-muted:#bfd0e5;
  max-width:1560px!important; padding:clamp(12px,2vw,28px)!important;
  background:radial-gradient(ellipse at 85% 0%,#173c66 0%,transparent 44%),linear-gradient(145deg,#081c38,#051225 75%)!important;
  color:var(--admin-ink)!important; min-height:100dvh!important;
  font-family:system-ui,"Yu Gothic",Meiryo,sans-serif!important;
  scrollbar-color:#9c8859 #0a203b;
}
.kazu-admin-shell > header {
  isolation:isolate; position:relative; overflow:hidden; min-height:132px; box-sizing:border-box;
  padding:24px clamp(16px,3vw,36px); align-items:center!important;
  background:linear-gradient(105deg,#071831 22%,#102e54 66%,#204675);
  border:1px solid #d5b46d; border-radius:15px;
  box-shadow:0 5px 20px #0004,inset 0 0 0 3px #d5b46d15;
}
.kazu-admin-banner-art {
  position:absolute; z-index:-1; right:0; top:0; width:min(60%,660px); height:100%;
  overflow:hidden; pointer-events:none;
  mask-image:linear-gradient(90deg,transparent 0%,#000 38%); -webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 38%);
}
.kazu-admin-banner-art::after {content:"";position:absolute;inset:0;background:linear-gradient(90deg,#081b36 0%,transparent 65%),linear-gradient(0deg,#06152d90,transparent 65%);}
.kazu-admin-shell > header h1 {margin:0;color:#f8df9c;font-size:clamp(20px,2.5vw,32px);letter-spacing:.035em;text-shadow:0 2px 7px #001;line-height:1.4;position:relative;}
.kazu-admin-shell > header h1::before {content:"MATH ADVENTURE  /  ADMIN";display:block;font-size:10px;letter-spacing:.24em;color:#ecd08f;margin-bottom:7px;}
.kazu-admin-shell > header > button {position:relative;align-self:flex-start;}
.kazu-admin-shell > header a {color:#f9e6b8;}
.kazu-admin-shell nav[aria-label="管理者メニュー"] {display:flex;align-items:stretch!important;gap:9px!important;padding:0;margin:14px 0 18px!important;}
.kazu-admin-shell button:not(.kazu-plain *),.kazu-admin-shell nav a {
  font:inherit;font-size:13px!important;font-weight:650!important;cursor:pointer;
  background:linear-gradient(180deg,#173a60,#0d2849)!important;color:#faedc8!important;
  border:1px solid #a88d56!important;border-radius:7px!important;min-height:40px!important;
  box-shadow:inset 0 1px 0 #ffffff12;box-sizing:border-box;line-height:1.4;
}
.kazu-admin-shell nav a {display:inline-flex;align-items:center;justify-content:center;}
.kazu-admin-shell button:hover:not(:disabled):not(.kazu-plain *),.kazu-admin-shell nav a:hover {border-color:#f5d785!important;background:#234b73!important;}
.kazu-admin-shell button:focus-visible,.kazu-admin-shell a:focus-visible,.kazu-admin-shell input:focus-visible,.kazu-admin-shell select:focus-visible,.kazu-admin-shell textarea:focus-visible {outline:3px solid #e6bf61;outline-offset:3px;}
.kazu-admin-shell button:disabled:not(.kazu-plain *) {opacity:.46;cursor:not-allowed;}
.kazu-admin-shell nav button[aria-current="page"] {background:linear-gradient(180deg,#ffe5a0,#ddb75a)!important;color:#112a45!important;border-color:#fff0bd!important;box-shadow:0 2px 12px #d7ac4b30;}
.kazu-admin-dark-panels > section,.kazu-admin-login > form,.kazu-admin-login > section {
  background:linear-gradient(150deg,#102d50,#0a213e 80%)!important;color:#f7f1e2!important;
  border:1px solid #b49a61!important;border-radius:14px!important;padding:clamp(14px,2vw,22px)!important;
  box-shadow:0 7px 18px #0003,inset 0 0 0 3px #e6c4770b;margin:14px 0!important;
}
.kazu-admin-dark-panels > section h2,.kazu-admin-login h2 {color:#f9df9d;font-size:clamp(19px,2vw,25px);line-height:1.35;}
.kazu-admin-dark-panels > section h2::before {content:"◇";font-size:.9em;color:#dfb85e;margin-right:9px;}
.kazu-admin-dark-panels > section h3 {color:#f3d59a;font-size:16px;}
.kazu-admin-dark-panels > section p,.kazu-admin-dark-panels > section small {color:#c6d7eb!important;line-height:1.65;}
.kazu-admin-login > section p,.kazu-admin-login > section summary,.kazu-admin-login > section label {color:#c6d7eb!important;line-height:1.65;}
.kazu-admin-dark-panels .kazu-admin-metric {
  background:linear-gradient(145deg,#1c4875,#103353)!important;border:1px solid #8e7950!important;
  border-radius:10px!important;color:#f7eed6!important;min-width:0!important;flex:1 1 160px;
  box-shadow:inset 0 1px 0 #ffffff15;padding:14px 16px!important;
}
.kazu-admin-metric strong {color:#ffe29a!important;font-variant-numeric:tabular-nums;font-size:clamp(24px,2.6vw,32px)!important;letter-spacing:.02em;}
.kazu-admin-metric div,.kazu-admin-metric small {color:#dce9fa!important;}
.kazu-admin-quickbank {background:linear-gradient(110deg,#f7e8b9,#e8c984)!important;color:#182b45!important;border:1px solid #f5db91!important;box-shadow:inset 0 0 0 3px #fff4cf60;}
.kazu-admin-dark-panels .kazu-admin-quickbank p {color:#263d55!important;}
.kazu-admin-production-status {background:#173b61!important;border:1px solid #88784e!important;color:#e9e6d8!important;}
.kazu-admin-production-status strong {color:#ffe29a!important;}
.kazu-admin-dark-panels table {border-collapse:separate!important;border-spacing:0!important;border:1px solid #6c6249;border-radius:8px;overflow:hidden;}
.kazu-sticky-table {overflow:auto;max-height:70vh;}
.kazu-admin-shell .kazu-sticky-table table {overflow:visible!important;}
.kazu-sticky-table thead {position:sticky;top:0;z-index:1;background:#edf2fa;}
.kazu-admin-dark-panels th {background:#17395b!important;color:#f9dfa3!important;font-weight:700;padding:10px 8px!important;border-bottom:1px solid #b39a65;}
.kazu-admin-dark-panels td {padding:8px!important;border-bottom:1px solid #274763!important;border-top:none!important;color:#edf1f5!important;vertical-align:middle;}
.kazu-admin-dark-panels tbody tr {background:#0a213e!important;}
.kazu-admin-dark-panels tbody tr:nth-child(even) {background:#102d4d!important;}
.kazu-admin-dark-panels tbody tr:hover,.kazu-admin-dark-panels tbody tr[data-selected="true"] {background:#21466a!important;}
.kazu-admin-dark-panels td strong {color:#f5e3b5;}
.kazu-admin-dark-panels .kazu-admin-stage-table {border-radius:9px;scrollbar-color:#a38b58 #0a203b;}
.kazu-admin-dark-panels .kazu-admin-stage-table table {min-width:660px;}
.kazu-admin-stage-badge {display:inline-block;border:1px solid #557da1;background:#1c466c;color:#e2edfb;border-radius:20px;padding:4px 9px;font-size:12px;white-space:nowrap;}
.kazu-admin-stage-badge[data-status="hundred_created"],.kazu-admin-stage-badge[data-status="final_creator_reviewed"],.kazu-admin-stage-badge[data-status="child_tested"] {border-color:#d0ad63;background:#5b4926;color:#fff0bd;}
.kazu-admin-dark-panels input:not([type="checkbox"]),.kazu-admin-dark-panels select,.kazu-admin-dark-panels textarea,.kazu-admin-login input {color:#f6f0e0!important;background:#081c35!important;border:1px solid #7b8eaa!important;border-radius:6px!important;padding:9px 10px!important;min-height:40px;box-sizing:border-box;max-width:100%;}
.kazu-admin-dark-panels input::placeholder {color:#aabbd1;}
.kazu-admin-dark-panels progress {accent-color:#e9c06d!important;}
.kazu-admin-dark-panels [role="alert"] {color:#ffdd9b!important;}
/* Review panels may be nested inside the two-column results grid. Scope the
   light palette to the actual panel, not its depth in the DOM. */
.kazu-admin-review .kazu-admin-paper {
  color:#172846!important;background:#f9fbff!important;border:1px solid #c6a969!important;border-radius:12px!important;color-scheme:light;
}
.kazu-admin-review .kazu-admin-paper h2,.kazu-admin-review .kazu-admin-paper h3,.kazu-admin-review .kazu-admin-paper h4 {color:#172846!important;}
.kazu-admin-review .kazu-admin-paper p,.kazu-admin-review .kazu-admin-paper label,.kazu-admin-review .kazu-admin-paper small {color:#344862!important;}
.kazu-admin-review .kazu-admin-paper a {color:#174f88!important;}
.kazu-admin-review .kazu-admin-paper input:not([type="checkbox"]),.kazu-admin-review .kazu-admin-paper select,.kazu-admin-review .kazu-admin-paper textarea {max-width:100%;box-sizing:border-box;color:#172846!important;background:#fff!important;border:1px solid #899ab0!important;border-radius:6px;padding:8px;}
.kazu-admin-review .kazu-admin-paper input::placeholder,.kazu-admin-review .kazu-admin-paper textarea::placeholder {color:#526382!important;}
.kazu-admin-review .kazu-admin-paper input[type="checkbox"] {accent-color:#214c75;}
.kazu-admin-review .kazu-admin-paper button:disabled {opacity:1!important;background:#e1e6ed!important;color:#46566b!important;border-color:#a9b5c4!important;}
.kazu-admin-review-badge {color:#172846!important;display:inline-block;font-weight:650;}
.kazu-admin-review .kazu-admin-question-link {width:100%;white-space:normal;overflow-wrap:anywhere;background:#edf3fb!important;color:#172846!important;border:1px solid #9fb5ce!important;font-weight:600!important;text-align:left;}
.kazu-admin-review .kazu-admin-question-link:hover:not(:disabled) {background:#dbe9f9!important;color:#172846!important;}
.kazu-admin-dark-panels .kazu-admin-island-name {color:#bfd0e5!important;}

@media(max-width:640px){
  .kazu-admin-shell {padding:10px!important;}
  .kazu-admin-shell > header {min-height:118px;padding:14px!important;gap:8px!important;}
  .kazu-admin-banner-art {width:75%;opacity:.72;}
  .kazu-admin-shell > header h1 {max-width:100%;font-size:19px;}
  .kazu-admin-shell nav[aria-label="管理者メニュー"] {gap:6px!important;}
  .kazu-admin-shell nav button,.kazu-admin-shell nav a {flex:1 1 auto;text-align:center;padding:8px!important;}
  .kazu-admin-dark-panels .kazu-admin-metric {flex:1 1 125px;padding:10px!important;}
  .kazu-admin-dark-panels > section label {max-width:100%;min-width:0;}
  .kazu-admin-dark-panels > section label select,.kazu-admin-dark-panels > section label input {width:100%;min-width:0!important;}
}
`;
