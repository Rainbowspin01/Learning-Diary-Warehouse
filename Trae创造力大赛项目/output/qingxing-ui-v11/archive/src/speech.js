/* 清行校园 · 语音朗读封装
 * 只使用浏览器内置 SpeechSynthesis；必须由用户显式触发；同时只允许一条语音。
 */
(function (global) {
  'use strict';

  var synth = global.speechSynthesis;
  var supported = !!(synth && typeof global.SpeechSynthesisUtterance === 'function');
  var current = null;
  var handlers = {};

  function stop() {
    if (!supported) return false;
    if (current || synth.speaking) {
      synth.cancel();
      current = null;
      var onend = handlers.onend;
      handlers = {};
      if (typeof onend === 'function') onend();
      return true;
    }
    return false;
  }

  function speak(text, options) {
    if (!supported || !text) return false;
    stop();
    var opts = options || {};
    var utter = new global.SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    utter.rate = 0.95;
    utter.pitch = 1;
    current = utter;
    handlers = opts;

    utter.onend = function () {
      current = null;
      var onend = handlers.onend;
      handlers = {};
      if (typeof onend === 'function') onend('end');
    };
    utter.onerror = function () {
      current = null;
      var onend = handlers.onend;
      handlers = {};
      if (typeof onend === 'function') onend('error');
    };

    synth.speak(utter);
    if (typeof opts.onstart === 'function') opts.onstart();
    return true;
  }

  function isSpeaking() {
    return !!(current || (supported && synth.speaking));
  }

  global.QXSpeech = {
    supported: supported,
    speak: speak,
    stop: stop,
    isSpeaking: isSpeaking
  };
})(window);
