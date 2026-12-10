(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canvas = document.querySelector('.noise');
  var context = canvas && canvas.getContext('2d');

  if (context) {
    var width = 220;
    var height = 140;
    canvas.width = width;
    canvas.height = height;

    var drawNoise = function () {
      var image = context.createImageData(width, height);
      var pixels = image.data;
      for (var i = 0; i < pixels.length; i += 4) {
        var value = Math.random() * 255;
        pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
        pixels[i + 3] = 255;
      }
      context.putImageData(image, 0, 0);
    };

    drawNoise();
    if (!reduceMotion) window.setInterval(drawNoise, 70);
  }

  var hudDate = document.getElementById('hudDate');
  var hudTime = document.getElementById('hudTime');
  var days = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'];
  var months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  var referenceDate = new Date(1993, 10, 29);
  if (hudDate) {
    hudDate.textContent = days[referenceDate.getDay()] + ' ' + referenceDate.getDate() + ' ' + months[referenceDate.getMonth()] + ' 1993';
  }

  var start = Date.now();
  var pad = function (value) { return String(value).padStart(2, '0'); };
  window.setInterval(function () {
    if (!hudTime) return;
    var seconds = Math.floor((Date.now() - start) / 1000);
    hudTime.textContent = pad(Math.floor(seconds / 3600)) + ':' +
      pad(Math.floor((seconds % 3600) / 60)) + ':' + pad(seconds % 60);
  }, 1000);

  window.addEventListener('message', function (event) {
    if (event.source !== window.parent || !event.data || event.data.type !== 'local-agent-idle') return;
    document.body.classList.toggle('idle-mode', event.data.idle === true);
  });

  if (reduceMotion) return;

  var scheduleGlitch = function () {
    window.setTimeout(function () {
      document.body.classList.add('glitch');
      window.setTimeout(function () {
        document.body.classList.remove('glitch');
        if (Math.random() > 0.55) {
          window.setTimeout(function () {
            document.body.classList.add('glitch');
            window.setTimeout(function () {
              document.body.classList.remove('glitch');
            }, 90);
          }, 120);
        }
        scheduleGlitch();
      }, 140);
    }, 3500 + Math.random() * 7000);
  };

  scheduleGlitch();
})();
