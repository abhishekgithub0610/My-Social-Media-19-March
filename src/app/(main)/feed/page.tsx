"use client";
import { Col, Row } from "react-bootstrap";
import LatestBlogsCard from "@/features/blog/components/LatestBlogsCard";
// import Stories from "@/features/post/components/Stories";
import Feeds from "@/features/post/components/Feeds";
import Followers from "@/Followers"; // to be confirmed/deleted
import CreatePostCard from "@/features/post/components/CreatePostCard";
import { SocialPostType } from "@/types/data";
import { useState } from "react";
import FeedTabs from "@/features/post/components/FeedTabs";
import styles from "./feed.module.css";

const Home = () => {
  const [posts, setPosts] = useState<SocialPostType[]>([]);

  const [selectedTab, setSelectedTab] = useState("page");

  return (
    <>
      <section aria-label="Feed" className={`vstack gap-4 ${styles.stream}`}>
        {/* <Stories /> */}
        <FeedTabs selectedTab={selectedTab} setSelectedTab={setSelectedTab} />
        {selectedTab === "friends" && (
          <CreatePostCard
            isUserProfile={true}
            onPostCreated={(newPost) => {
              setPosts((previous) => [newPost, ...previous]);
            }}
          />
        )}
        <Feeds
          posts={posts}
          setPosts={setPosts}
          feedType={selectedTab as "friends" | "page"}
          pageId="All"
        />{" "}
      </section>

      <aside aria-label="Suggestions and blogs" className={styles.suggestions}>
        <Row className="g-4">
          <Col sm={6} lg={12}>
            <Followers />
          </Col>

          <Col sm={6} lg={12}>
            <LatestBlogsCard />
          </Col>
        </Row>
      </aside>
    </>
  );
};

export default Home;
