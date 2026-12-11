// One-off: which locale tag strings make V8's Intl throw?
const tests = ['en_US', 'en-US', 'en', '', 'EN_us', 'en__US', 'q', 'en-USposix'];
for (const t of tests) {
  try {
    console.log(JSON.stringify(t), '->', Intl.getCanonicalLocales(t).join('|'));
  } catch (e) {
    console.log(JSON.stringify(t), 'THROWS', e.name + ':', e.message);
  }
}