import io
def sub(p,old,new):
    s=io.open(p,encoding='utf-8',newline='').read()
    if '\r\n' in s: old,new=old.replace('\n','\r\n'),new.replace('\n','\r\n')
    assert s.count(old)==1,(p,old[:60],s.count(old)); io.open(p,'w',encoding='utf-8',newline='').write(s.replace(old,new))
p='src/domain/playServer.ts'
sub(p,"async function issue(): Promise<string> {","async function issue(refused?: string): Promise<string> {")
sub(p,"  remembered = issued.result.secret as string;\n","""  // Another tab may have kept a key while this one was asking: that one is used, not replaced.
  const other = await kept();
  if (other && other !== refused) return remembered = other;
  remembered = issued.result.secret as string;
""")
sub(p,"  issuing ??= issue().finally","  issuing ??= issue(refused).finally")
sub(p,"async function secret(refused?: string): Promise<string> {\n","async function secret(refused?: string): Promise<string> {\n  askedToPlay = true;\n")
sub(p,"// `refused` is a key","// Set once a round asks for the key: a key issued meanwhile for the number is then not unplayed.\nlet askedToPlay = false;\n\n// `refused` is a key")
sub(p,"    try { await AsyncStorage.setItem(unplayedKeyStorage, key); } catch","    try { if (!askedToPlay) await AsyncStorage.setItem(unplayedKeyStorage, key); } catch")
p='src/components/OwnerDevicePanel.web.tsx'
sub(p,"""    try { key = keyOfThisBrowser(window.localStorage); window.localStorage.setItem(ownerKeyStorage, key); }
    catch { setProblem('このブラウザは記録を残せないため、オンにできません。'); return; }
    if (await ask({ action: 'here', key, agent: window.navigator.userAgent })) setHere(await browserNumber(window.localStorage));""","""    const refused = 'このブラウザは記録を残せないため、オンにできません。';
    try { key = keyOfThisBrowser(window.localStorage); } catch { setProblem(refused); return; }
    if (!await ask({ action: 'here', key, agent: window.navigator.userAgent })) return;
    // Kept only once the server has it, so that a failure leaves no number that is not listed.
    try { window.localStorage.setItem(ownerKeyStorage, key); setHere(await browserNumber(window.localStorage)); }
    catch { setProblem(refused); }""")
