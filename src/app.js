// TripBuddy loader: โหลดสคริปต์ 4 ส่วนตามลำดับก่อน DOMContentLoaded + ตั้งค่า PWA
(function () {
  var parts = ['tb-core.js', 'tb-account.js', 'tb-trip.js', 'tb-stays.js', 'tb-theme.js'];
  for (var i = 0; i < parts.length; i++) {
    document.write('<script src="./' + parts[i] + '?v=20261220d"><' + '/script>');
  }

  try {
    var head = document.head || document.getElementsByTagName('head')[0];
    var link = document.createElement('link');
    link.rel = 'manifest';
    link.href = './manifest.webmanifest';
    head.appendChild(link);
    var theme = document.createElement('meta');
    theme.name = 'theme-color';
    theme.content = (getComputedStyle(document.documentElement).getPropertyValue('--accent-primary') || '').trim() || '#6366f1';
    head.appendChild(theme);
    var touch = document.createElement('link');
    touch.rel = 'apple-touch-icon';
    touch.href = './icon-192.png';
    head.appendChild(touch);
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  } catch (e) { /* PWA เป็นส่วนเสริม ไม่กระทบการทำงานหลัก */ }
})();
