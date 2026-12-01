import multer from "multer";
import { randomUUID } from "node:crypto";

const allowedMimeTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
];

const upload = multer({
    storage: multer.diskStorage({
        destination: "uploads/",
        filename: (req, file, callback) => {
            const filename = `${randomUUID()}_${file.originalname}`;
            callback(null, filename);
        }
    }),
    limits: {
        fileSize: 1024 * 1024 * 5
    },
    fileFilter: (req, file, callback)=> {
        if(!allowedMimeTypes.includes(file.mimetype)) {
            return callback(new Error("Allow only .jpg, .jpeg, .png and .webp types"))
        }
        // callback(null, false);
        callback(null, true);
    }
});

export default upload;