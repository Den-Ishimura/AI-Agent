
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;


  var canvases = document.querySelectorAll('canvas.noise');
  if (canvases.length) {
    var W = 220, H = 140;
    var targets = [];
    canvases.forEach(function (c) {
      c.width = W;
      c.height = H;
      targets.push(c.getContext('2d'));
    });

    var drawNoise = function () {
      var img = targets[0].createImageData(W, H);
      var d = img.data;
      for (var i = 0; i < d.length; i += 4) {
        var v = Math.random() * 255;
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
      targets.forEach(function (ctx) { ctx.putImageData(img, 0, 0); });
    };

    drawNoise();
    if (!reduce) setInterval(drawNoise, 70);
  }


  var hudDate = document.getElementById('hudDate');
  var hudTime = document.getElementById('hudTime');
  var days = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'];
  var months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];


  
  var fake = new Date(1993, 10, 29);
  if (hudDate) {
    hudDate.textContent = days[fake.getDay()] + ' ' + fake.getDate() + ' ' + months[fake.getMonth()] + ' 1993';
  }

  var start = Date.now();
  var pad = function (n) { return String(n).padStart(2, '0'); };

  setInterval(function () {
    if (!hudTime) return;
    var s = Math.floor((Date.now() - start) / 1000);
    hudTime.textContent = pad(Math.floor(s / 3600)) + ':' + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60);
  }, 1000);


  
  var scheduleGlitch = function () {
    var wait = 3500 + Math.random() * 7000;
    setTimeout(function () {
      document.body.classList.add('glitch');
      setTimeout(function () {
        document.body.classList.remove('glitch');
        if (Math.random() > 0.55) {
          setTimeout(function () {
            document.body.classList.add('glitch');
            setTimeout(function () { document.body.classList.remove('glitch'); }, 90);
          }, 120);
        }
        scheduleGlitch();
      }, 140);
    }, wait);
  };
  if (!reduce) scheduleGlitch();


  
  var glyphs = '█▓▒░#@%&?/\\<>';
  document.querySelectorAll('[data-corrupt]').forEach(function (el) {
    var original = el.textContent;

    var corrupt = function () {
      var chars = original.split('');
      var n = 2 + Math.floor(Math.random() * 3);
      for (var i = 0; i < n; i++) {
        var idx = Math.floor(Math.random() * chars.length);
        if (chars[idx] !== ' ') chars[idx] = glyphs[Math.floor(Math.random() * glyphs.length)];
      }
      el.textContent = chars.join('');
      setTimeout(function () { el.textContent = original; }, 120);
    };

    if (!reduce) {
      (function loop() {
        setTimeout(function () { corrupt(); loop(); }, 4000 + Math.random() * 9000);
      })();
    }
  });


  
  var links = document.querySelectorAll('.side-menu a');
  links.forEach(function (link) {
    link.addEventListener('click', function (e) {
      e.preventDefault(); 
      links.forEach(function (l) {
        l.classList.remove('is-active');
        l.removeAttribute('aria-current');
      });
      link.classList.add('is-active');
      link.setAttribute('aria-current', 'page');
    });
  });
})();
