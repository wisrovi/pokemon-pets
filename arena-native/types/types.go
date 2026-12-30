package types

type DuelRound struct {
	Actor         string  `json:"actor"`
	Element       string  `json:"element"`
	Damage        int     `json:"damage"`
	Effectiveness float64 `json:"effectiveness"`
	AttackerHpPct int     `json:"attackerHpPct"`
	DefenderHpPct int     `json:"defenderHpPct"`
	IsCrit        bool    `json:"isCrit"`
	IsDodged      bool    `json:"isDodged"`
	IsUltimate    bool    `json:"isUltimate"`
	UltimateName  string  `json:"ultimateName"`
}

type DuelPayload struct {
	RaidID          string      `json:"raidId"`
	DurationMs      int         `json:"durationMs"`
	AttackerOwner   string      `json:"attackerOwner"`
	AttackerPetName string      `json:"attackerPetName"`
	AttackerSpecie  string      `json:"attackerSpecie"`
	AttackerSprite  string      `json:"attackerSprite"`
	AttackerSpritePath string   `json:"attackerSpritePath,omitempty"`
	AttackerPmdID   string      `json:"attackerPmdId,omitempty"`
	AttackerType    string      `json:"attackerType,omitempty"`
	AttackerLevel   int         `json:"attackerLevel,omitempty"`
	AttackerShiny   bool        `json:"attackerShiny,omitempty"`
	AttackerStreak  int         `json:"attackerStreak,omitempty"`
	DefenderOwner   string      `json:"defenderOwner"`
	DefenderPetName string      `json:"defenderPetName"`
	DefenderSpecie  string      `json:"defenderSpecie"`
	DefenderSprite  string      `json:"defenderSprite"`
	DefenderSpritePath string   `json:"defenderSpritePath,omitempty"`
	DefenderPmdID   string      `json:"defenderPmdId,omitempty"`
	DefenderType    string      `json:"defenderType,omitempty"`
	DefenderLevel   int         `json:"defenderLevel,omitempty"`
	DefenderShiny   bool        `json:"defenderShiny,omitempty"`
	DefenderStreak  int         `json:"defenderStreak,omitempty"`
	HasCodingBuff   bool        `json:"hasCodingBuff,omitempty"`
	DefenderWon     bool        `json:"defenderWon"`
	Weather         string      `json:"weather"`
	WagerCoins      int         `json:"wagerCoins"`
	Rounds          []DuelRound `json:"rounds"`
	Summary         string      `json:"summary"`
	ArenaZone       string      `json:"arenaZone,omitempty"`
	SpriteScale     float64     `json:"spriteScale,omitempty"`
	Opacity         float64     `json:"opacity,omitempty"`
	EnableSound     bool        `json:"enableSound,omitempty"`
}

type CompanionFriend struct {
	Name   string `json:"name"`
	Specie string `json:"specie"`
	PmdId  string `json:"pmdId,omitempty"`
}

type TrailVisitCommand struct {
	Action       string `json:"action"` // depart | arrive
	TargetName   string `json:"targetName,omitempty"`
	FriendName   string `json:"friendName,omitempty"`
	FriendSpecie string `json:"friendSpecie,omitempty"`
	FriendPmdId  string `json:"friendPmdId,omitempty"`
	DurationMs   int    `json:"durationMs,omitempty"`
}

type TrailEvent struct {
	ID        string `json:"id"`
	Kind      string `json:"kind"` // berries | npc_win | friend_visit | souvenir
	Detail    string `json:"detail"`
	GoldDelta int    `json:"goldDelta"`
	XpDelta   int    `json:"xpDelta"`
	Timestamp string `json:"timestamp"`
}

type EdgeCompanionPayload struct {
	Enabled        bool              `json:"enabled"`
	PetName        string            `json:"petName"`
	Specie         string            `json:"specie"`
	PmdId          string            `json:"pmdId,omitempty"`
	Edge           string            `json:"edge"`           // bottom | top | right
	Opacity        float64           `json:"opacity"`        // default 0.45
	Size           int               `json:"size,omitempty"` // default 36 (24..96)
	Speed          float64           `json:"speed,omitempty"`// default 1.2 (0.4..3.0)
	CursorGhostPx  int               `json:"cursorGhostPx"`  // default 60
	StealthDoor    string            `json:"stealthDoor"`    // none | arena | gym
	PomodoroBubble string            `json:"pomodoroBubble"` // e.g. "⏰ 5m"
	DeepWork       bool              `json:"deepWork,omitempty"`
	TypingActive   bool              `json:"typingActive,omitempty"`
	HasCodeErrors  bool              `json:"hasCodeErrors,omitempty"`
	Aura           string            `json:"aura,omitempty"`
	Friends        []CompanionFriend `json:"friends,omitempty"`
	EventsUrl      string            `json:"eventsUrl,omitempty"`
}

type BossInspectPayload struct {
	Show        bool     `json:"show"`
	BossName    string   `json:"bossName"`
	BossSpecie  string   `json:"bossSpecie"`
	BossPmdId   string   `json:"bossPmdId,omitempty"`
	HpPct       int      `json:"hpPct"`
	BossCharge  int      `json:"bossCharge"`
	Fighting    bool     `json:"fighting"`
	HasPortal   bool     `json:"hasPortal"`
	Slayers     []string `json:"slayers,omitempty"`
	Opacity     float64  `json:"opacity,omitempty"`
	Size        int      `json:"size,omitempty"`
	Corner      string   `json:"corner,omitempty"`
	Speed       float64  `json:"speed,omitempty"`
	ShowSlayers *bool    `json:"showSlayers,omitempty"`
	ShowHp      *bool    `json:"showHp,omitempty"`
	ShowCharge  *bool    `json:"showCharge,omitempty"`
}
