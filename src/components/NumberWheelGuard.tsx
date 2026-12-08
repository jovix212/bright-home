// Browsers step a focused number field when the mouse wheel turns over it, so
// scrolling down the Subject fees grid could quietly change a price (105 became
// 104.95). Blurring the field on wheel lets the page scroll and leaves the value
// alone. One document listener covers every number field in the app.
//
// Inlined in <head> like ThemeScript so it is active before hydration.
export function NumberWheelGuard() {
  const js = `document.addEventListener("wheel",function(e){var t=e.target;if(t&&t.tagName==="INPUT"&&t.type==="number"&&document.activeElement===t)t.blur()},{passive:true})`;
  return <script dangerouslySetInnerHTML={{ __html: js }} />;
}
