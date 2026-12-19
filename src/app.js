// TripBuddy loader: โหลดสคริปต์ย่อยตามลำดับก่อน DOMContentLoaded + ตั้งค่า PWA
(function () {
  var parts = ['app-1.js', 'app-2.js', 'app-3.js', 'app-4.js', 'app-5.js', 'app-6.js', 'app-7.js', 'app-8.js', 'app-9.js', 'app-10.js', 'app-11.js', 'app-12.js'];
  for (var i = 0; i < parts.length; i++) {
    document.write('<script src="./' + parts[i] + '?v=20261219b"><' + '/script>');
  }

  try {
    var head = document.head || document.getElementsByTagName('head')[0];
    var link = document.createElement('link');
    link.rel = 'manifest';
    link.href = './manifest.webmanifest';
    head.appendChild(link);
    var theme = document.createElement('meta');
    theme.name = 'theme-color';
    theme.content = '#6366f1';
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
