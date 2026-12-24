import { Buffer } from "buffer";
const multer: any = ({ limits = {} }: any = {}) => {
  const read = (keep: (name: string) => boolean, put: (req: any, files: any[]) => void) => async (req: any, _res: any, next: any) => {
    const type = req.headers["content-type"] || "";
    if (!type.startsWith("multipart/form-data")) return next();
    try {
      const form = await new Response(req.raw, { headers: { "content-type": type } }).formData();
      const files: any[] = [];
      for (const [fieldname, value] of (form as any).entries()) {
        if (typeof value === "string") { req.body[fieldname] = value; continue; }
        if (!keep(fieldname)) return next(Object.assign(new Error("Unexpected field"), { code: "LIMIT_UNEXPECTED_FILE", statusCode: 400 }));
        if (limits.fileSize && value.size > limits.fileSize) return next(Object.assign(new Error("File too large"), { code: "LIMIT_FILE_SIZE", statusCode: 400 }));
        files.push({ fieldname, originalname: value.name, mimetype: value.type, size: value.size, buffer: Buffer.from(await value.arrayBuffer()) });
      }
      put(req, files);
      next();
    } catch (err) { next(Object.assign(new Error("The upload could not be read."), { statusCode: 400 })); }
  };
  return { single: (name: string) => read((n) => n === name, (req, f) => { req.file = f[0]; }), any: () => read(() => true, (req, f) => { req.files = f; }) };
};
multer.memoryStorage = () => ({});
export default multer;
