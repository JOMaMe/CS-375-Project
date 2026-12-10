class RoomState {
    constructor() {
      this.status = 0;
      this.players = new Map();
      this.host = "";
      this.gameState = {};
      this.musicSelections = new Map();
      this.musicTracks = new Map();
      this.musicLastTracks = new Map();
    }
  }
  
module.exports = RoomState;