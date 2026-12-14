export const repository = "https://github.com/Azurboy/Second-Look";
export const service = "https://second-look-observatory.ube-e.chatgpt.site";
export const pagesOrigin = "https://azurboy.github.io";
export const isPages = typeof document !== "undefined" && !!document.querySelector('meta[name="second-look-pages"]');
export const asset = (path:string) => isPages ? "." + path : path;
export const hosted = (path:string) => isPages ? service + path : path;
export const publicAPI = (path:string) => {
  const [resource,query=""] = path.replace(/^\/api\//,"").split("?");
  if (!["map","reviews","results"].includes(resource)) throw new Error("请在主站操作。");
  return service + "/api/public?resource=" + resource + "&" + query;
};
