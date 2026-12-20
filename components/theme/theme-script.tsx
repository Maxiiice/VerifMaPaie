/**
 * Script inline exécuté avant le premier rendu : applique le thème choisi (ou celui du système)
 * sans flash. Lit localStorage côté client pour garder les pages statiques.
 */
const code = `(function(){try{var t=localStorage.getItem("vmp-theme")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-theme",d?"dark":"light");document.documentElement.setAttribute("data-theme-pref",t)}catch(e){}})()`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
