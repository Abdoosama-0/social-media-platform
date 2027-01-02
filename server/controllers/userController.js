require('dotenv').config()
const sessionCookie = require("../config/sessionCookie");
const redis=require('../config/redis')
const User=require('../models/User')
const {isValidEmail} = require('../utility/validate')

const findUsers = async (req, res) => {
  try {
    const { q } = req.query; // search keyword

    if (!q || q.trim() === "") {
      return res.status(400).json({
        msg: "search query is required",
      });
    }

 const users = await User.find({
  username: { $regex: q, $options: "i" }
})
      .select("name email username profileImageURL")
      .limit(20)
      .lean();

    return res.status(200).json({
      results: users,
      count: users.length,
    });

  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};

const getMyData = async (req, res) => {
  try {
    const currentUserId = req.user.userID;

    const user = await User.findById(req.user.userID)
      .select("-password")
      .populate({
        path: "posts",
        populate: {
          path: "author",
          select: "name profileImageURL",
        },
      })
      .lean();

    if (!user) {
      return res.status(404).json({
        msg: "there is no user",
      });
    }

const formattedPosts = (user.posts || [])
  .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  .map((post) => ({
    ...post,
    commentsCount: post.comments?.length || 0,
     isLiked: post.likes.some(
      (id) => id.toString() === currentUserId
    ),
  }));
  user.posts = formattedPosts;

    return res.status(200).json({
      user,
      postsCount: formattedPosts.length,
      followersCount: user.followers?.length || 0,
      followingCount: user.following?.length || 0,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};

const updateUserData=async(req,res)=>{
    let {name,username , email ,profileImageURL} =req.body
    if(!name && !username && !email && !req.file){
        return res.status(400).json({msg:"Please provide at least one field to update"})
        }
     if (email) {
    const result = await isValidEmail(email);
    if (!result.valid) {
      return res.status(400).json({ msg: result.msg });
    }
  }
    if (req.file) {
        profileImageURL = req.file.path;
        }

    const updates = {
      ...(name && { name }),
      ...(username && { username }),
      ...(email && { email }),
      ...(profileImageURL && { profileImageURL }),
    };

    const user=await User.findByIdAndUpdate(req.user.userID,updates,{new:true})

    if(!user){return res.status(404).json({msg:"there is no user"})}
 

    return res.status(200).json({user:user})
}

const deleteUser=async(req,res)=>{
    const user = await User.findByIdAndDelete(req.user.userID)
    if(!user){ return res.status(404).json({msg:"there is no user"})}
    res.clearCookie("access_token", sessionCookie);
    await redis.del(`refresh:${req.user.userID}`);
    return res.status(200).json({msg:"user deleted successfully",user:user})
}
// Commit both edges together on a MongoDB replica set.
const follow = async (req,res) => {
  const viewer=req.user.userID,target=req.params.userId
  if(!require('mongoose').isObjectIdOrHexString(target)||viewer===target.toLowerCase())
    return res.status(400).json({msg:'Invalid follow target'})
  const result=await User.db.transaction(async session=>{
    const user=await User.findById(viewer).select('following').session(session)
    if(!user||!await User.exists({_id:target}).session(session))return null
    const following=!user.following.some(id=>id.equals(target))
    const op=following?'$addToSet':'$pull'
    await User.updateOne({_id:viewer},{[op]:{following:target}},{session})
    await User.updateOne({_id:target},{[op]:{followers:viewer}},{session})
    return following
  })
  if(result===null)return res.status(404).json({msg:'User not found'})
  res.json({msg:result?'Followed successfully':'Unfollowed successfully',isFollowing:result})
}
const getUserData = async (req, res) => {
  try {
const currentUserId = req.user.userID;
        const { userId } = req.params;

    const user = await User.findById(userId)
      .select("-password")
      .populate({
        path: "posts",
        populate: {
          path: "author",
          select: "name profileImageURL",
        },
      })
      .lean();

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }
let isFollowingAuthor = null;
  if(currentUserId.toString() !== userId.toString()){
 isFollowingAuthor = user.followers.some(
  (id) => id.toString() === currentUserId
);
  }
const formattedPosts = (user.posts || [])
  .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  .map((post) => ({
    ...post,
    commentsCount: post.comments?.length || 0,
    isFollowingAuthor,
    isLiked: post.likes.some(
      (id) => id.toString() === currentUserId
    ),
  }));
  
    return res.status(200).json({
      user: {
        ...user,
        posts: formattedPosts,
      },


      postsCount: formattedPosts.length,

      followersCount: user.followers?.length || 0,

      followingCount: user.following?.length || 0,
      isFollowingAuthor,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};



const getUserFollowers = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId)
      .populate({
        path: "followers",
        select: "_id profileImageURL username",
        options: { limit: 1000 },
      });

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.status(200).json({
      followers: user.followers,
    });

  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};
const getUserFollowing = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId)
      .populate({
        path: "following",
        select: "_id profileImageURL username",
        options: { limit: 1000 },
      });

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.status(200).json({
      following: user.following,
    });

  } catch (error) {
    return res.status(500).json({
      message: error.message,
    });
  }
};
module.exports={getMyData,updateUserData,deleteUser,follow,getUserData,getUserFollowers,getUserFollowing,findUsers}
