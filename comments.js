(() => {
  "use strict";

  const projectUrl = "https://cbaowfvrlglvfxbiqnuw.supabase.co";
  const publishableKey = "sb_publishable_k7ASAVelyAQ16Wn5t9ysTw_mUeM4D7h";
  const savedNameKey = "davidkalu:comment-name";
  const headers = {
    apikey: publishableKey,
    Authorization: "Bearer " + publishableKey
  };

  document.querySelectorAll("[data-comment-section]").forEach((section) => {
    const slug = section.dataset.postSlug;
    const list = section.querySelector("[data-comments-list]");
    const form = section.querySelector("[data-comment-form]");
    const identity = section.querySelector("[data-comment-identity]");
    const status = section.querySelector("[data-comment-status]");
    let savedName = (() => { try { return localStorage.getItem(savedNameKey) || ""; } catch { return ""; } })();

    identity.innerHTML = `
      <label class="comment-field">How should your name appear?
        <select name="identityMode">
          ${savedName ? '<option value="saved">Use saved name: ' + escapeHtml(savedName) + '</option>' : ''}
          <option value="new">${savedName ? "Use a different name" : "Use a name"}</option>
          <option value="anonymous">Comment anonymously</option>
        </select>
      </label>
      <label class="comment-field" data-new-name-field>${savedName ? "New name" : "Display name"}
        <input name="username" maxlength="32" autocomplete="nickname" placeholder="Choose a display name" ${savedName ? "" : "required"} />
      </label>`;

    const modeSelect = identity.querySelector('[name="identityMode"]');
    const nameField = identity.querySelector("[data-new-name-field]");
    const nameInput = identity.querySelector('[name="username"]');
    if (savedName && modeSelect.value === "saved") nameField.hidden = true;
    modeSelect.addEventListener("change", () => {
      const showName = modeSelect.value === "new";
      nameField.hidden = !showName;
      nameInput.required = showName;
      if (showName) nameInput.focus();
    });

    function escapeHtml(value) {
      return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      })[char]);
    }

    const parentInput = document.createElement("input");
    parentInput.type = "hidden";
    parentInput.name = "parent_comment_id";
    const replyContext = document.createElement("div");
    replyContext.className = "comment-reply-context";
    replyContext.hidden = true;
    const replyLabel = document.createElement("span");
    const cancelReply = document.createElement("button");
    cancelReply.type = "button";
    cancelReply.className = "comment-reply-cancel";
    cancelReply.textContent = "Cancel reply";
    replyContext.append(replyLabel, cancelReply);
    form.insertBefore(parentInput, form.firstChild);
    form.insertBefore(replyContext, identity);
    const commentVoterKey = "davidkalu:like-voter-id";
    function currentVoterId() {
      try {
        let id = localStorage.getItem(commentVoterKey);
        if (!id) {
          id = typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
                const random = Math.random() * 16 | 0;
                return (char === "x" ? random : (random & 3 | 8)).toString(16);
              });
          localStorage.setItem(commentVoterKey, id);
        }
        return id;
      } catch {
        return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
          const random = Math.random() * 16 | 0;
          return (char === "x" ? random : (random & 3 | 8)).toString(16);
        });
      }
    }
    const commentVoterId = currentVoterId();

    cancelReply.addEventListener("click", () => {
      parentInput.value = "";
      replyContext.hidden = true;
      form.querySelector('[name="body"]').focus();
    });

    function setReplyTarget(comment) {
      parentInput.value = comment.id;
      replyLabel.textContent = "Replying to " + comment.author_name;
      replyContext.hidden = false;
      form.querySelector('[name="body"]').focus();
    }

    async function loadCommentLikeCounts(comments, signal) {
      const counts = new Map();
      if (!comments.length) return counts;
      try {
        const url = new URL(projectUrl + "/rest/v1/comment_likes");
        url.searchParams.set("select", "comment_id");
        url.searchParams.set("comment_id", "in.(" + comments.map((comment) => comment.id).join(",") + ")");
        const response = await fetch(url, { headers, signal });
        if (!response.ok) throw new Error("Could not load comment likes");
        (await response.json()).forEach((like) => counts.set(like.comment_id, (counts.get(like.comment_id) || 0) + 1));
      } catch {}
      return counts;
    }

    async function likeComment(comment, button, countLabel) {
      if (button.disabled) return;
      const likedKey = "davidkalu:liked-comment:" + comment.id;
      try {
        if (localStorage.getItem(likedKey) === "1") {
          button.setAttribute("aria-pressed", "true");
          button.disabled = true;
          button.querySelector(".comment-like-label").textContent = "Liked";
          return;
        }
      } catch {}
      button.disabled = true;
      try {
        const response = await fetch(projectUrl + "/rest/v1/comment_likes", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ comment_id: comment.id, voter_id: commentVoterId })
        });
        if (!response.ok && response.status !== 409) throw new Error("Could not like comment");
        try { localStorage.setItem(likedKey, "1"); } catch {}
        button.setAttribute("aria-pressed", "true");
        button.querySelector(".comment-like-label").textContent = "Liked";
        countLabel.textContent = String(Number(countLabel.dataset.count || 0) + (response.status === 409 ? 0 : 1));
        countLabel.dataset.count = countLabel.textContent;
      } catch {
        button.disabled = false;
        button.querySelector(".comment-like-label").textContent = "Like";
      }
    }

    function renderComments(comments, likeCounts) {
      list.replaceChildren();
      if (!comments.length) {
        const empty = document.createElement("p");
        empty.className = "comments-empty";
        empty.textContent = "No comments yet. You could be the first.";
        list.append(empty);
        return;
      }
      const byId = new Map(comments.map((comment) => [comment.id, { ...comment, replies: [] }]));
      const roots = [];
      byId.forEach((comment) => {
        const parent = comment.parent_comment_id && byId.get(comment.parent_comment_id);
        (parent ? parent.replies : roots).push(comment);
      });

      function makeCard(comment) {
        const card = document.createElement("article");
        card.className = "comment-card";
        const header = document.createElement("header");
        const byline = document.createElement("div");
        const author = document.createElement("span");
        author.className = "comment-author";
        author.textContent = comment.author_name;
        const country = document.createElement("span");
        country.className = "comment-country";
        country.textContent = " · " + comment.country;
        byline.append(author, country);
        const time = document.createElement("time");
        time.className = "comment-time";
        time.dateTime = comment.created_at;
        time.textContent = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(comment.created_at));
        header.append(byline, time);
        const body = document.createElement("p");
        body.textContent = comment.body;

        const actions = document.createElement("div");
        actions.className = "comment-actions";
        const likeButton = document.createElement("button");
        likeButton.type = "button";
        likeButton.className = "comment-like-button";
        likeButton.setAttribute("aria-pressed", "false");
        likeButton.setAttribute("aria-label", "Like comment by " + comment.author_name);
        const heart = document.createElement("span");
        heart.setAttribute("aria-hidden", "true");
        heart.textContent = "♡";
        const likeText = document.createElement("span");
        likeText.className = "comment-like-label";
        likeText.textContent = "Like";
        const count = document.createElement("span");
        count.className = "comment-like-count";
        count.dataset.count = String(likeCounts.get(comment.id) || 0);
        count.textContent = count.dataset.count;
        likeButton.append(heart, likeText, count);
        const likedKey = "davidkalu:liked-comment:" + comment.id;
        try {
          if (localStorage.getItem(likedKey) === "1") {
            likeButton.disabled = true;
            likeButton.setAttribute("aria-pressed", "true");
            heart.textContent = "♥";
            likeText.textContent = "Liked";
          }
        } catch {}
        likeButton.addEventListener("click", () => likeComment(comment, likeButton, count));

        const replyButton = document.createElement("button");
        replyButton.type = "button";
        replyButton.className = "comment-reply-button";
        replyButton.textContent = "Reply";
        replyButton.addEventListener("click", () => setReplyTarget(comment));
        actions.append(likeButton, replyButton);
        card.append(header, body, actions);

        if (comment.replies.length) {
          const replyList = document.createElement("div");
          replyList.className = "comment-replies";
          comment.replies.forEach((reply) => replyList.append(makeCard(reply)));
          card.append(replyList);
        }
        return card;
      }
      roots.forEach((comment) => list.append(makeCard(comment)));
    }

    async function loadComments() {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const url = new URL(projectUrl + "/rest/v1/post_comments");
        url.searchParams.set("select", "id,post_slug,parent_comment_id,author_name,country,body,created_at");
        url.searchParams.set("post_slug", "eq." + slug);
        url.searchParams.set("order", "created_at.asc");
        const response = await fetch(url, { headers, signal: controller.signal });
        if (!response.ok) throw new Error("Could not load comments");
        const comments = await response.json();
        renderComments(comments, await loadCommentLikeCounts(comments, controller.signal));
      } catch {
        list.textContent = "Comments are unavailable right now. Please try again later.";
      } finally {
        clearTimeout(timeout);
      }
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      status.textContent = "";
      const data = new FormData(form);
      const mode = data.get("identityMode");
      const displayName = mode === "anonymous" ? "Anonymous" : mode === "saved" ? savedName : String(data.get("username") || "").trim();
      const country = String(data.get("country") || "").trim();
      const body = String(data.get("body") || "").trim();
      if (!displayName || !country || !body) {
        status.textContent = "Please add your country and comment, then choose a name option.";
        return;
      }

      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = "Sending…";
      try {
        const response = await fetch(projectUrl + "/rest/v1/post_comments", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ post_slug: slug, parent_comment_id: parentInput.value || null, author_name: displayName, country, body })
        });
        if (!response.ok) throw new Error("Comment could not be submitted");
        if (mode === "new") {
          try { localStorage.setItem(savedNameKey, displayName); } catch {}
          if (!savedName) {
            savedName = displayName;
            const savedOption = new Option("Use saved name: " + savedName, "saved", true, true);
            modeSelect.add(savedOption, 0);
          }
        }
        const wasReply = Boolean(parentInput.value);
        form.reset();
        parentInput.value = "";
        replyContext.hidden = true;
        modeSelect.value = savedName ? "saved" : "new";
        nameField.hidden = Boolean(savedName);
        nameInput.required = !savedName;
        await loadComments();
        status.textContent = wasReply ? "Your reply is live. Thanks for joining in." : "Your comment is live now. Thanks for joining in.";
      } catch {
        status.textContent = "That comment didn’t go through. Please try again in a moment.";
      } finally {
        button.disabled = false;
        button.innerHTML = 'Post comment <span aria-hidden="true">↗</span>';
      }
    });

    loadComments();
  });

  const voterKey = "davidkalu:like-voter-id";
  function makeVoterId() {
    try {
      let id = localStorage.getItem(voterKey);
      if (!id) {
        id = typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
              const random = Math.random() * 16 | 0;
              return (char === "x" ? random : (random & 3 | 8)).toString(16);
            });
        localStorage.setItem(voterKey, id);
      }
      return id;
    } catch {
      return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
        const random = Math.random() * 16 | 0;
        return (char === "x" ? random : (random & 3 | 8)).toString(16);
      });
    }
  }
  const voterId = makeVoterId();

  document.querySelectorAll("[data-post-like]").forEach((section) => {
    const slug = section.dataset.postSlug;
    const button = section.querySelector(".post-like-button");
    const label = section.querySelector("[data-like-label]");
    const countLabel = section.querySelector("[data-like-count]");
    const likedKey = "davidkalu:liked:" + slug;
    const wasLiked = () => { try { return localStorage.getItem(likedKey) === "1"; } catch { return false; } };
    const setLiked = () => {
      try { localStorage.setItem(likedKey, "1"); } catch {}
      button.setAttribute("aria-pressed", "true");
      button.disabled = true;
      label.textContent = "You liked this post";
      section.querySelector(".post-like-heart").textContent = "♥";
    };

    if (wasLiked()) setLiked();

    async function loadLikeCount() {
      try {
        const url = new URL(projectUrl + "/rest/v1/post_likes");
        url.searchParams.set("select", "id");
        url.searchParams.set("post_slug", "eq." + slug);
        const response = await fetch(url, {
          headers: { ...headers, Prefer: "count=exact", Range: "0-0" }
        });
        if (!response.ok) throw new Error("Count unavailable");
        const range = response.headers.get("Content-Range") || "";
        if (!range.includes("/")) throw new Error("Count unavailable");
        const total = Number(range.split("/").pop());
        if (!Number.isFinite(total)) throw new Error("Count unavailable");
        countLabel.textContent = total + (total === 1 ? " like" : " likes");
      } catch {
        countLabel.textContent = "Likes unavailable";
      }
    }

    button.addEventListener("click", async () => {
      if (wasLiked()) { setLiked(); return; }
      button.disabled = true;
      label.textContent = "Adding your like…";
      try {
        const response = await fetch(projectUrl + "/rest/v1/post_likes", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json", Prefer: "return=minimal" },
          body: JSON.stringify({ post_slug: slug, voter_id: voterId })
        });
        if (response.ok || response.status === 409) {
          setLiked();
          await loadLikeCount();
        } else {
          throw new Error("Like could not be saved");
        }
      } catch {
        button.disabled = false;
        label.textContent = "Like this post";
        countLabel.textContent = "Couldn’t save your like. Try again.";
      }
    });

    loadLikeCount();
  });
})();
