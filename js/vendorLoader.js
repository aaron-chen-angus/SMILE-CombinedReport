/* Classic (non-module) script. Loads pinned libraries from /vendor first, then falls back to jsDelivr with SRI.
   Exposes window.__vendorReady (Promise) that resolves when all libraries are present. */
(function () {
  var LIBS = [
    { test: function () { return window.Papa; }, local: 'vendor/papaparse.min.js', cdn: 'https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js', sri: 'sha384-D/t0ZMqQW31H3az8ktEiNb39wyKnS82iFY52QPACM+IjKW3jDUhyIgh2PApRqJZs' },
    { test: function () { return window.Chart; }, local: 'vendor/chart.umd.js', cdn: 'https://cdn.jsdelivr.net/npm/chart.js@4.5.0/dist/chart.umd.js', sri: 'sha384-iU8HYtnGQ8Cy4zl7gbNMOhsDTTKX02BTXptVP/vqAWIaTfM7isw76iyZCsjL2eVi' },
    { test: function () {
        var C = window.Chart; if (!C) return false;
        try { if (C.registry.plugins.get('annotation')) return true; } catch (e) {}
        var P = window['chartjs-plugin-annotation'];
        if (P) { C.register(P.default || P); return true; }
        return false;
      }, local: 'vendor/chartjs-plugin-annotation.min.js', cdn: 'https://cdn.jsdelivr.net/npm/chartjs-plugin-annotation@3.1.0/dist/chartjs-plugin-annotation.min.js', sri: 'sha384-3N9GHhCtN3CQef6tNfqgZlv7sQLYIkcChN+uaTZ7xVdzKYp/SjBNPxa92+hM7EAY' },
    { test: function () { return window.jspdf; }, local: 'vendor/jspdf.umd.min.js', cdn: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js', sri: 'sha384-en/ztfPSRkGfME4KIm05joYXynqzUgbsG5nMrj/xEFAHXkeZfO3yMK8QQ+mP7p1/' },
    { test: function () { return window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API.autoTable; }, local: 'vendor/jspdf.plugin.autotable.min.js', cdn: 'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js', sri: 'sha384-Xl/CUCfJbzsngMp0CFxkmF0VW/8C160IsGujqeQlIhaGxKz2+JsIGORFqtCPeldF' }
  ];
  function load(src, sri) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src;
      if (sri) { s.integrity = sri; s.crossOrigin = 'anonymous'; }
      s.onload = res; s.onerror = function () { rej(new Error('failed ' + src)); };
      document.head.appendChild(s);
    });
  }
  window.__vendorReady = LIBS.reduce(function (p, lib) {
    return p.then(function () {
      if (lib.test()) return;
      return load(lib.local).catch(function () { return load(lib.cdn, lib.sri); }).then(function () {
        if (!lib.test()) throw new Error('Library did not initialise: ' + lib.local);
      });
    });
  }, Promise.resolve());
})();
