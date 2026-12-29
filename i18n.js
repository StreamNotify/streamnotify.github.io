(() => {
  const identity = value => String(value);
  window.StreamNotifyI18n = {
    language: "ru",
    setLanguage: () => "ru",
    t: identity
  };
  const nativeAlert = window.alert.bind(window);
  const nativeConfirm = window.confirm.bind(window);
  window.alert = message => nativeAlert(identity(message));
  window.confirm = message => nativeConfirm(identity(message));
  const nativeSetCustomValidity = HTMLInputElement.prototype.setCustomValidity;
  HTMLInputElement.prototype.setCustomValidity = function(message) {
    return nativeSetCustomValidity.call(this, identity(message));
  };
})();
