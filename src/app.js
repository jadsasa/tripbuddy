// TripBuddy loader: โหลดสคริปต์ทีละส่วนตามลำดับก่อน DOMContentLoaded + ลงทะเบียน Service Worker (PWA)
(function () {
  var parts = ['tb-core.js', 'tb-render.js', 'tb-forms.js', 'tb-api.js', 'tb-account.js', 'tb-overview.js', 'tb-itinerary.js', 'tb-extras.js', 'tb-stays.js', 'tb-theme.js', 'tb-summary.js'];
  for (var i = 0; i < parts.length; i++) {
    document.write('<script src="./' + parts[i] + '?v=20270102a"><' + '/script>');
  }

  try {
    // manifest / theme-color / apple-touch-icon อยู่ใน index.html แล้ว
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  } catch (e) { /* PWA เป็นส่วนเสริม ไม่กระทบการทำงานหลัก */ }
})();
