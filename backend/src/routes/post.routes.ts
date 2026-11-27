
import { Router } from "express";

import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";
import postMediaUpload from "../middleware/postMediaUpload.js";

import {
  createPost,
  getFeed,
  getDiscoverFeed,
  getPost,
  updatePost,
  deletePost,
  likePost,
  unlikePost,
  createComment,
  getComments,
  deleteComment,
  reportPost,
  getMyPosts
} from "../controllers/post.controller.js";

const router = Router();

router.use(authenticate, authorize("user"));

router.get("/feed", getFeed);
router.get("/discover", getDiscoverFeed);
router.get("/mine", getMyPosts);

router.post("/", postMediaUpload.array("media", 4), createPost);

router.get("/:postId", getPost);

router.patch(
  "/:postId",
  postMediaUpload.array("media", 4),
  updatePost
);

router.delete("/:postId", deletePost);

router.post("/:postId/like", likePost);
router.delete("/:postId/like", unlikePost);

router.post("/:postId/comments", createComment);
router.get("/:postId/comments", getComments);

router.delete(
  "/:postId/comments/:commentId",
  deleteComment
);

router.post("/:postId/report", reportPost);

export default router;
