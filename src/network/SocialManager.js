/**
 * SocialManager - Firebase Auth + Firestore for accounts and friends.
 *
 * Requires Firebase to be initialized before use.
 * Firebase config should be set in index.html or a config file.
 *
 * Firestore structure:
 *   users/{uid} → { nickname, avatarUrl, stats: { wins, kills, games }, createdAt }
 *   users/{uid}/friends/{friendUid} → { nickname, addedAt }
 *   friendRequests/{requestId} → { from, fromNickname, to, status: 'pending'|'accepted'|'rejected', createdAt }
 */
export class SocialManager {
  constructor() {
    this.auth = null;
    this.db = null;
    this.currentUser = null;
    this.userProfile = null;
    this.friendsList = [];
    this.pendingRequests = [];
    this.onlineStatuses = new Map();
    this.initialized = false;
  }

  /**
   * Initialize Firebase services
   */
  init() {
    if (typeof firebase === 'undefined') {
      console.warn('[Social] Firebase not loaded - social features disabled');
      return false;
    }

    try {
      this.auth = firebase.auth();
      this.db = firebase.firestore();
      this.initialized = true;

      // Listen for auth state changes
      this.auth.onAuthStateChanged((user) => {
        this.currentUser = user;
        if (user) {
          this.loadUserProfile();
          this.loadFriends();
          this.updateOnlineStatus(true);
        }
      });

      console.log('[Social] Firebase initialized');
      return true;
    } catch (e) {
      console.error('[Social] Firebase init failed:', e);
      return false;
    }
  }

  /**
   * Sign in with Google
   */
  async signInWithGoogle() {
    if (!this.initialized) return null;
    try {
      const provider = new firebase.auth.GoogleAuthProvider();
      const result = await this.auth.signInWithPopup(provider);
      await this.ensureUserProfile(result.user);
      return result.user;
    } catch (e) {
      console.error('[Social] Google sign-in failed:', e);
      return null;
    }
  }

  /**
   * Sign in as guest (anonymous)
   */
  async signInAsGuest(nickname = 'Guest') {
    if (!this.initialized) {
      // Offline mode - create fake user
      this.currentUser = { uid: 'guest_' + Date.now(), displayName: nickname };
      this.userProfile = { nickname, stats: { wins: 0, kills: 0, games: 0 } };
      return this.currentUser;
    }

    try {
      const result = await this.auth.signInAnonymously();
      await this.ensureUserProfile(result.user, nickname);
      return result.user;
    } catch (e) {
      console.error('[Social] Guest sign-in failed:', e);
      // Fallback to offline
      this.currentUser = { uid: 'guest_' + Date.now(), displayName: nickname };
      this.userProfile = { nickname, stats: { wins: 0, kills: 0, games: 0 } };
      return this.currentUser;
    }
  }

  /**
   * Sign out
   */
  async signOut() {
    if (this.initialized && this.auth) {
      await this.updateOnlineStatus(false);
      await this.auth.signOut();
    }
    this.currentUser = null;
    this.userProfile = null;
    this.friendsList = [];
  }

  /**
   * Ensure user profile exists in Firestore
   */
  async ensureUserProfile(user, defaultNickname) {
    if (!this.db || !user) return;

    const userRef = this.db.collection('users').doc(user.uid);
    const doc = await userRef.get();

    if (!doc.exists) {
      const profile = {
        nickname: defaultNickname || user.displayName || 'Player',
        avatarUrl: user.photoURL || '',
        stats: { wins: 0, kills: 0, games: 0 },
        online: true,
        lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      };
      await userRef.set(profile);
      this.userProfile = profile;
    } else {
      this.userProfile = doc.data();
    }
  }

  /**
   * Load user profile
   */
  async loadUserProfile() {
    if (!this.db || !this.currentUser) return;

    const doc = await this.db.collection('users').doc(this.currentUser.uid).get();
    if (doc.exists) {
      this.userProfile = doc.data();
    }
  }

  /**
   * Update nickname
   */
  async updateNickname(newNickname) {
    if (!this.db || !this.currentUser) {
      if (this.userProfile) this.userProfile.nickname = newNickname;
      return;
    }

    await this.db.collection('users').doc(this.currentUser.uid).update({
      nickname: newNickname,
    });
    this.userProfile.nickname = newNickname;
  }

  /**
   * Update game stats
   */
  async updateStats(won, kills) {
    if (!this.db || !this.currentUser) return;

    const userRef = this.db.collection('users').doc(this.currentUser.uid);
    await userRef.update({
      'stats.games': firebase.firestore.FieldValue.increment(1),
      'stats.kills': firebase.firestore.FieldValue.increment(kills),
      'stats.wins': firebase.firestore.FieldValue.increment(won ? 1 : 0),
    });
  }

  /**
   * Update online status
   */
  async updateOnlineStatus(online) {
    if (!this.db || !this.currentUser) return;

    await this.db.collection('users').doc(this.currentUser.uid).update({
      online,
      lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
    });
  }

  // === FRIENDS ===

  /**
   * Search for a user by nickname
   */
  async searchUsers(nickname) {
    if (!this.db) return [];

    const snapshot = await this.db.collection('users')
      .where('nickname', '>=', nickname)
      .where('nickname', '<=', nickname + '\uf8ff')
      .limit(10)
      .get();

    return snapshot.docs
      .filter(doc => doc.id !== this.currentUser?.uid)
      .map(doc => ({ uid: doc.id, ...doc.data() }));
  }

  /**
   * Send friend request
   */
  async sendFriendRequest(targetUid) {
    if (!this.db || !this.currentUser) return false;

    try {
      await this.db.collection('friendRequests').add({
        from: this.currentUser.uid,
        fromNickname: this.userProfile?.nickname || 'Player',
        to: targetUid,
        status: 'pending',
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
      return true;
    } catch (e) {
      console.error('[Social] Failed to send friend request:', e);
      return false;
    }
  }

  /**
   * Accept friend request
   */
  async acceptFriendRequest(requestId, fromUid, fromNickname) {
    if (!this.db || !this.currentUser) return;

    const batch = this.db.batch();

    // Update request status
    batch.update(this.db.collection('friendRequests').doc(requestId), {
      status: 'accepted',
    });

    // Add to both users' friends subcollection
    batch.set(
      this.db.collection('users').doc(this.currentUser.uid)
        .collection('friends').doc(fromUid),
      { nickname: fromNickname, addedAt: firebase.firestore.FieldValue.serverTimestamp() }
    );

    batch.set(
      this.db.collection('users').doc(fromUid)
        .collection('friends').doc(this.currentUser.uid),
      { nickname: this.userProfile?.nickname || 'Player', addedAt: firebase.firestore.FieldValue.serverTimestamp() }
    );

    await batch.commit();
    await this.loadFriends();
  }

  /**
   * Reject friend request
   */
  async rejectFriendRequest(requestId) {
    if (!this.db) return;
    await this.db.collection('friendRequests').doc(requestId).update({
      status: 'rejected',
    });
  }

  /**
   * Load friends list
   */
  async loadFriends() {
    if (!this.db || !this.currentUser) return;

    const snapshot = await this.db.collection('users')
      .doc(this.currentUser.uid)
      .collection('friends')
      .get();

    this.friendsList = snapshot.docs.map(doc => ({
      uid: doc.id,
      ...doc.data(),
    }));

    // Load online status for each friend
    for (const friend of this.friendsList) {
      const userDoc = await this.db.collection('users').doc(friend.uid).get();
      if (userDoc.exists) {
        friend.online = userDoc.data().online || false;
        friend.nickname = userDoc.data().nickname || friend.nickname;
      }
    }
  }

  /**
   * Load pending friend requests (incoming)
   */
  async loadPendingRequests() {
    if (!this.db || !this.currentUser) return;

    const snapshot = await this.db.collection('friendRequests')
      .where('to', '==', this.currentUser.uid)
      .where('status', '==', 'pending')
      .get();

    this.pendingRequests = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data(),
    }));
  }

  /**
   * Remove friend
   */
  async removeFriend(friendUid) {
    if (!this.db || !this.currentUser) return;

    const batch = this.db.batch();
    batch.delete(
      this.db.collection('users').doc(this.currentUser.uid)
        .collection('friends').doc(friendUid)
    );
    batch.delete(
      this.db.collection('users').doc(friendUid)
        .collection('friends').doc(this.currentUser.uid)
    );
    await batch.commit();
    await this.loadFriends();
  }

  // === HELPERS ===

  getNickname() {
    return this.userProfile?.nickname || this.currentUser?.displayName || 'Guest';
  }

  getUid() {
    return this.currentUser?.uid || null;
  }

  isLoggedIn() {
    return !!this.currentUser;
  }

  isGuest() {
    return this.currentUser?.isAnonymous === true ||
           this.currentUser?.uid?.startsWith('guest_');
  }
}
