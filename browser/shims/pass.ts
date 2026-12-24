// Cookie parsing is done by the Express stand-in; security headers and rate limits have no job inside one visitor's own browser.
const factory: any = () => (_req: any, _res: any, next: any) => next();
export default factory;
