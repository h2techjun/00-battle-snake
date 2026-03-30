import { CONFIG } from '../config.js';

/**
 * FriendList UI - Phaser container panel for friend management.
 * Shows friends list with online status and invite buttons.
 * Used in RoomScene for inviting friends.
 * Works in offline mode (no Firebase) with empty list.
 */
export class FriendList {
  constructor(scene, social, network) {
    this.scene = scene;
    this.social = social;    // SocialManager instance (can be null)
    this.network = network;  // NetworkManager instance
    this.container = null;
    this.visible = false;
    this.friendItems = [];
    this.searchQuery = '';
    this.searchEditing = false;
    this.tab = 'friends'; // 'friends' | 'search'
  }

  /**
   * Build the panel (hidden by default).
   * Call show() to display it.
   */
  create() {
    const W = 320;
    const H = 420;
    const cx = CONFIG.WORLD_WIDTH / 2;
    const cy = CONFIG.WORLD_HEIGHT / 2;
    const panelX = cx - W / 2;
    const panelY = cy - H / 2;

    this.panelW = W;
    this.panelH = H;
    this.panelX = panelX;
    this.panelY = panelY;

    this.container = this.scene.add.container(0, 0).setDepth(2000);

    // Background overlay (dim)
    this.overlay = this.scene.add.rectangle(
      CONFIG.WORLD_WIDTH / 2, CONFIG.WORLD_HEIGHT / 2,
      CONFIG.WORLD_WIDTH, CONFIG.WORLD_HEIGHT,
      0x000000, 0.6
    ).setInteractive(); // block clicks through
    this.container.add(this.overlay);

    // Panel background
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x0d0d2a, 0.97);
    bg.fillRoundedRect(panelX, panelY, W, H, 8);
    bg.lineStyle(1.5, 0x00ffff, 0.6);
    bg.strokeRoundedRect(panelX, panelY, W, H, 8);
    this.container.add(bg);

    // Title
    const title = this.scene.add.text(cx, panelY + 22, 'FRIENDS', {
      fontFamily: 'monospace', fontSize: '18px', fontStyle: 'bold', color: '#00ffff',
    }).setOrigin(0.5);
    this.container.add(title);

    // Close button
    const closeBtn = this.scene.add.text(panelX + W - 14, panelY + 10, '✕', {
      fontFamily: 'monospace', fontSize: '16px', color: '#ff3333',
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ffffff'));
    closeBtn.on('pointerout', () => closeBtn.setColor('#ff3333'));
    closeBtn.on('pointerdown', () => this.hide());
    this.container.add(closeBtn);

    // Tab buttons
    this._buildTabs(panelX, panelY, W);

    // Content area
    this.contentContainer = this.scene.add.container(0, 0);
    this.container.add(this.contentContainer);

    // Search bar (always present)
    this._buildSearchBar(panelX, panelY, W);

    // Scroll list area
    this.listY = panelY + 110;
    this.listHeight = H - 130;

    this.container.setVisible(false);
  }

  _buildTabs(panelX, panelY, W) {
    const tabY = panelY + 48;
    const halfW = W / 2;

    this.tabFriends = this.scene.add.text(
      panelX + halfW / 2, tabY, 'FRIENDS', {
        fontFamily: 'monospace', fontSize: '13px', color: '#00ffff',
      }
    ).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.tabSearch = this.scene.add.text(
      panelX + halfW + halfW / 2, tabY, 'SEARCH', {
        fontFamily: 'monospace', fontSize: '13px', color: '#666688',
      }
    ).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.tabFriends.on('pointerdown', () => this.setTab('friends'));
    this.tabSearch.on('pointerdown', () => this.setTab('search'));

    // Tab underline indicator
    this.tabIndicator = this.scene.add.graphics();
    this._drawTabIndicator();

    this.container.add(this.tabFriends);
    this.container.add(this.tabSearch);
    this.container.add(this.tabIndicator);
  }

  _drawTabIndicator() {
    this.tabIndicator.clear();
    this.tabIndicator.lineStyle(2, 0x00ffff, 0.8);
    const halfW = this.panelW / 2;
    const tabY = this.panelY + 57;
    if (this.tab === 'friends') {
      this.tabIndicator.lineBetween(this.panelX + 10, tabY, this.panelX + halfW - 10, tabY);
    } else {
      this.tabIndicator.lineBetween(this.panelX + halfW + 10, tabY, this.panelX + this.panelW - 10, tabY);
    }
  }

  _buildSearchBar(panelX, panelY, W) {
    const sy = panelY + 70;

    const searchBg = this.scene.add.graphics();
    searchBg.fillStyle(0x111130, 1);
    searchBg.fillRoundedRect(panelX + 10, sy, W - 20, 26, 4);
    searchBg.lineStyle(1, 0x333366, 0.8);
    searchBg.strokeRoundedRect(panelX + 10, sy, W - 20, 26, 4);
    this.container.add(searchBg);

    this.searchDisplay = this.scene.add.text(panelX + 20, sy + 13, 'Search nickname...', {
      fontFamily: 'monospace', fontSize: '12px', color: '#555577',
    }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });

    this.searchDisplay.on('pointerdown', () => {
      this.searchEditing = true;
      this.searchQuery = '';
      this.searchDisplay.setColor('#ffffff');
      this.searchDisplay.setText('|');
      this.setTab('search');
    });

    this.container.add(this.searchDisplay);

    // Keyboard handler
    this._keyHandler = (event) => {
      if (!this.visible || !this.searchEditing) return;
      if (event.key === 'Escape') {
        this.searchEditing = false;
        this.searchDisplay.setColor('#555577');
        this.searchDisplay.setText(this.searchQuery || 'Search nickname...');
      } else if (event.key === 'Enter') {
        this.searchEditing = false;
        this.searchDisplay.setColor('#aaaacc');
        this._runSearch(this.searchQuery);
      } else if (event.key === 'Backspace') {
        this.searchQuery = this.searchQuery.slice(0, -1);
        this.searchDisplay.setText((this.searchQuery || '') + '|');
      } else if (event.key.length === 1 && this.searchQuery.length < 20) {
        this.searchQuery += event.key;
        this.searchDisplay.setText(this.searchQuery + '|');
      }
    };
    this.scene.input.keyboard.on('keydown', this._keyHandler);
  }

  setTab(tab) {
    this.tab = tab;
    this.tabFriends.setColor(tab === 'friends' ? '#00ffff' : '#666688');
    this.tabSearch.setColor(tab === 'search' ? '#00ffff' : '#666688');
    this._drawTabIndicator();
    this._refreshList();
  }

  async show() {
    this.visible = true;
    this.container.setVisible(true);

    if (this.social) {
      await this.social.loadFriends();
      await this.social.loadPendingRequests();
    }
    this._refreshList();
  }

  hide() {
    this.visible = false;
    this.searchEditing = false;
    this.container.setVisible(false);
  }

  toggle() {
    if (this.visible) this.hide();
    else this.show();
  }

  _clearListItems() {
    this.friendItems.forEach(item => item.destroy());
    this.friendItems = [];
  }

  _refreshList() {
    this._clearListItems();

    if (this.tab === 'friends') {
      this._renderFriendsList();
    } else {
      // Search results shown on search
      this._renderSearchResults(this._lastSearchResults || []);
    }
  }

  _renderFriendsList() {
    const friends = this.social ? this.social.friendsList : [];
    const pendingReqs = this.social ? this.social.pendingRequests : [];
    const cx = this.panelX + this.panelW / 2;

    // Pending requests section
    if (pendingReqs.length > 0) {
      const hdr = this.scene.add.text(cx, this.listY, `-- ${pendingReqs.length} PENDING REQUEST(S) --`, {
        fontFamily: 'monospace', fontSize: '11px', color: '#ffcc00',
      }).setOrigin(0.5);
      this.friendItems.push(hdr);

      pendingReqs.forEach((req, i) => {
        this._addPendingRequestItem(req, this.listY + 18 + i * 34);
      });
    }

    const offsetY = pendingReqs.length > 0 ? this.listY + 22 + pendingReqs.length * 34 : this.listY;

    if (friends.length === 0) {
      const msg = this.scene.add.text(cx, offsetY + 20, 'No friends yet.\nSearch to add friends!', {
        fontFamily: 'monospace', fontSize: '13px', color: '#555577', align: 'center',
      }).setOrigin(0.5);
      this.friendItems.push(msg);
      return;
    }

    // Sort: online first
    const sorted = [...friends].sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));
    sorted.forEach((friend, i) => {
      this._addFriendItem(friend, offsetY + i * 36);
    });
  }

  _addFriendItem(friend, y) {
    const { panelX, panelW } = this;
    const onlineColor = friend.online ? '#00ff88' : '#444466';

    // Online dot
    const dot = this.scene.add.graphics();
    dot.fillStyle(friend.online ? 0x00ff88 : 0x333355, 1);
    dot.fillCircle(panelX + 20, y + 10, 5);
    this.friendItems.push(dot);

    // Name
    const nameText = this.scene.add.text(panelX + 34, y + 2, friend.nickname, {
      fontFamily: 'monospace', fontSize: '13px', color: '#ccccee',
    });
    this.friendItems.push(nameText);

    // Status
    const statusText = this.scene.add.text(panelX + 34, y + 17, friend.online ? 'Online' : 'Offline', {
      fontFamily: 'monospace', fontSize: '10px', color: onlineColor,
    });
    this.friendItems.push(statusText);

    // Invite button (only if in a room and friend is online)
    if (this.network && this.network.room && friend.online) {
      const invBtn = this.scene.add.text(panelX + panelW - 14, y + 10, '[ INVITE ]', {
        fontFamily: 'monospace', fontSize: '11px', color: '#00ff66',
      }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true });

      invBtn.on('pointerover', () => invBtn.setColor('#ffffff'));
      invBtn.on('pointerout', () => invBtn.setColor('#00ff66'));
      invBtn.on('pointerdown', () => this._inviteFriend(friend));
      this.friendItems.push(invBtn);
    }

    // Divider
    const div = this.scene.add.graphics();
    div.lineStyle(1, 0x222244, 0.8);
    div.lineBetween(panelX + 10, y + 30, panelX + panelW - 10, y + 30);
    this.friendItems.push(div);
  }

  _addPendingRequestItem(req, y) {
    const { panelX, panelW } = this;
    const cx = panelX + panelW / 2;

    const nameText = this.scene.add.text(panelX + 14, y + 5, `${req.fromNickname} wants to be friends`, {
      fontFamily: 'monospace', fontSize: '11px', color: '#aaaacc',
    });
    this.friendItems.push(nameText);

    // Accept button
    const accBtn = this.scene.add.text(panelX + panelW - 80, y + 17, '[✓ YES]', {
      fontFamily: 'monospace', fontSize: '11px', color: '#00ff66',
    }).setInteractive({ useHandCursor: true });
    accBtn.on('pointerdown', async () => {
      if (this.social) {
        await this.social.acceptFriendRequest(req.id, req.from, req.fromNickname);
        this._refreshList();
      }
    });
    this.friendItems.push(accBtn);

    // Reject button
    const rejBtn = this.scene.add.text(panelX + panelW - 14, y + 17, '[✗ NO]', {
      fontFamily: 'monospace', fontSize: '11px', color: '#ff4444',
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    rejBtn.on('pointerdown', async () => {
      if (this.social) {
        await this.social.rejectFriendRequest(req.id);
        await this.social.loadPendingRequests();
        this._refreshList();
      }
    });
    this.friendItems.push(rejBtn);
  }

  _renderSearchResults(results) {
    const cx = this.panelX + this.panelW / 2;

    if (!this.social || !this.social.initialized) {
      const msg = this.scene.add.text(cx, this.listY + 20, 'Sign in to search players', {
        fontFamily: 'monospace', fontSize: '12px', color: '#555577', align: 'center',
      }).setOrigin(0.5);
      this.friendItems.push(msg);
      return;
    }

    if (results.length === 0) {
      const msg = this.scene.add.text(cx, this.listY + 20, 'No results.\nType a nickname and press Enter.', {
        fontFamily: 'monospace', fontSize: '12px', color: '#555577', align: 'center',
      }).setOrigin(0.5);
      this.friendItems.push(msg);
      return;
    }

    const friendUids = new Set((this.social.friendsList || []).map(f => f.uid));

    results.forEach((user, i) => {
      this._addSearchResultItem(user, this.listY + i * 36, friendUids.has(user.uid));
    });
  }

  _addSearchResultItem(user, y, alreadyFriend) {
    const { panelX, panelW } = this;

    const nameText = this.scene.add.text(panelX + 14, y + 6, user.nickname, {
      fontFamily: 'monospace', fontSize: '13px', color: '#ccccee',
    });
    this.friendItems.push(nameText);

    if (alreadyFriend) {
      const tag = this.scene.add.text(panelX + panelW - 14, y + 10, '[FRIEND]', {
        fontFamily: 'monospace', fontSize: '11px', color: '#666688',
      }).setOrigin(1, 0.5);
      this.friendItems.push(tag);
    } else {
      const addBtn = this.scene.add.text(panelX + panelW - 14, y + 10, '[ + ADD ]', {
        fontFamily: 'monospace', fontSize: '11px', color: '#ffcc00',
      }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true });
      addBtn.on('pointerover', () => addBtn.setColor('#ffffff'));
      addBtn.on('pointerout', () => addBtn.setColor('#ffcc00'));
      addBtn.on('pointerdown', async () => {
        if (this.social) {
          const ok = await this.social.sendFriendRequest(user.uid);
          addBtn.setText(ok ? '[SENT!]' : '[FAIL]');
          addBtn.setColor(ok ? '#00ff66' : '#ff3333');
          addBtn.removeInteractive();
        }
      });
      this.friendItems.push(addBtn);
    }

    const div = this.scene.add.graphics();
    div.lineStyle(1, 0x222244, 0.8);
    div.lineBetween(panelX + 10, y + 30, panelX + panelW - 10, y + 30);
    this.friendItems.push(div);
  }

  async _runSearch(query) {
    this._clearListItems();

    if (!query || query.length < 2) {
      this._lastSearchResults = [];
      this._renderSearchResults([]);
      return;
    }

    const cx = this.panelX + this.panelW / 2;
    const loading = this.scene.add.text(cx, this.listY + 20, 'Searching...', {
      fontFamily: 'monospace', fontSize: '13px', color: '#888888',
    }).setOrigin(0.5);
    this.friendItems.push(loading);

    if (this.social && this.social.initialized) {
      const results = await this.social.searchUsers(query);
      this._lastSearchResults = results;
      this._clearListItems();
      this._renderSearchResults(results);
    } else {
      this._lastSearchResults = [];
      this._clearListItems();
      this._renderSearchResults([]);
    }
  }

  async _inviteFriend(friend) {
    if (!this.social || !this.social.initialized) return;
    if (!this.network || !this.network.room) return;

    const roomCode = this.network.getRoomCode();
    if (!roomCode) return;

    // Send invite via Firestore (store invite notification)
    try {
      await this.social.db.collection('invites').add({
        from: this.social.getUid(),
        fromNickname: this.social.getNickname(),
        to: friend.uid,
        roomCode,
        roomId: this.network.room.roomId,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });

      // Visual feedback
      this._clearListItems();
      const cx = this.panelX + this.panelW / 2;
      const msg = this.scene.add.text(cx, this.listY + 20,
        `Invited ${friend.nickname}!\nThey'll see the room code:${roomCode}`, {
          fontFamily: 'monospace', fontSize: '13px', color: '#00ff66', align: 'center',
        }
      ).setOrigin(0.5);
      this.friendItems.push(msg);

      this.scene.time.delayedCall(2000, () => {
        if (this.visible) this._refreshList();
      });
    } catch (e) {
      console.warn('[FriendList] invite failed', e);
    }
  }

  destroy() {
    if (this._keyHandler) {
      this.scene.input.keyboard.off('keydown', this._keyHandler);
    }
    this._clearListItems();
    if (this.container) this.container.destroy();
  }
}
