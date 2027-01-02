// Frozen pre-optimization HTTP handler, mounted only by the isolated test harness.
const Post=require('../models/Post')
const User=require('../models/User')
//http://localhost:3000/posts/?page=1
const getPosts = async (req, res) => {
  try {
    const limit = 10;

    const page = parseInt(req.query.page) || 1;
    const skip = (page - 1) * limit;
    const currentUser = await User.findById(req.user.userID)
      .select("following")
      .lean();
      if (!currentUser) {
        return res.status(404).json({
          msg: "User not found",

        });
      }

    const followingSet = new Set(
      currentUser.following.map(id => id.toString())
    );

    const posts = await Post.find()
      .populate(
        "author",
        "name profileImageURL"
      )
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const postsWithCommentsCount = posts.map((post) => ({
      ...post,
      commentsCount: post.comments?.length || 0,

      // هل المستخدم الحالي متابع صاحب البوست؟
      isFollowingAuthor: followingSet.has(
        post.author._id.toString()
      ),
       isLiked: post.likes.some(
    (id) => id.toString() === currentUser._id.toString()
  ),
    }));

    const count =
      await Post.countDocuments();

    res.json({
      posts: postsWithCommentsCount,
      count,
      currentPage: page,
      hasMore:
        skip + posts.length < count,
    });

  } catch (err) {
    console.log(err);

    res.status(500).json({
      msg: "server error",
    });
  }
};

module.exports=getPosts
