const versionSelect = document.querySelector(".version-select");
versionSelect?.addEventListener("change", () => {
  const url = versionSelect.value;
  if (!url) return;
  window.open(url, "_blank", "noopener");
  versionSelect.value = "";
});
