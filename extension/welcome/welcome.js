/**
 * What the helper uses, and the person's agreement to it. Shown when the helper is installed, and from its panel
 * while it is off. Until "Agree and turn on" is pressed, the service worker refuses everything else.
 */
const $ = (id) => document.getElementById(id);
const ask = (type) => chrome.runtime.sendMessage({ type }).catch(() => null);

function show(section) {
  for (const id of ["ask", "on", "off"]) $(id).hidden = id !== section;
}

async function showOn() {
  show("on");
  $("on-text").textContent = "Checking your WonderWorks sign-in…";
  const s = await ask("status");
  $("on-text").textContent = s?.connected ? "It is connected to your WonderWorks account." : "Sign in to WonderWorks in this browser and it connects by itself.";
}

$("agree").addEventListener("click", async () => {
  $("agree").disabled = true;
  const r = await ask("agree");
  $("agree").disabled = false;
  if (r?.ok) await showOn();
});
$("later").addEventListener("click", () => show("off"));
$("back").addEventListener("click", () => show("ask"));

void ask("agreement").then((r) => (r?.ok ? showOn() : undefined));
