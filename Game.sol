// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title Reach 21: Blockchain Duel (BIS Blockchain Game Lab, Group 1)
/// @notice Two wallets take turns adding 1-3 to a shared total.
///         The player whose move makes the total exactly equal to the target wins.
///         All rules are checked here, so they cannot be bypassed by editing the web page.
contract Reach21 {
    enum GameStatus { None, Waiting, Active, Finished }

    struct Game {
        address player1;     // creator, moves first
        address player2;     // second, different wallet
        address turn;        // whose move it is now
        uint8 target;        // 15..31, chosen by the creator
        uint8 total;         // current sum
        GameStatus status;
        address winner;
        address lastMover;
        uint8 lastAmount;
    }

    uint8 public constant MIN_TARGET = 15;
    uint8 public constant MAX_TARGET = 31;
    uint8 public constant MIN_STEP = 1;
    uint8 public constant MAX_STEP = 3;

    Game private game;
    uint256 public gameId;                     // increases with every new game
    mapping(address => uint256) public wins;   // win statistics survive new games

    event GameCreated(uint256 indexed gameId, address indexed player1, uint8 target);
    event GameStarted(uint256 indexed gameId, address indexed player1, address indexed player2, uint8 target);
    event MoveMade(uint256 indexed gameId, address indexed player, uint8 amount, uint8 newTotal);
    event GameFinished(uint256 indexed gameId, address indexed winner, uint8 target);
    event GameCancelled(uint256 indexed gameId, address indexed player1);

    /// @notice Wallet 1 creates a new match. Allowed when no match is waiting or running.
    function createGame(uint8 target) external {
        require(
            game.status != GameStatus.Waiting && game.status != GameStatus.Active,
            "A game is already waiting or active"
        );
        require(target >= MIN_TARGET && target <= MAX_TARGET, "Target must be 15-31");

        gameId += 1;
        game = Game({
            player1: msg.sender,
            player2: address(0),
            turn: address(0),
            target: target,
            total: 0,
            status: GameStatus.Waiting,
            winner: address(0),
            lastMover: address(0),
            lastAmount: 0
        });
        emit GameCreated(gameId, msg.sender, target);
    }

    /// @notice A different wallet joins the waiting match. Player 1 moves first.
    function joinGame() external {
        require(game.status == GameStatus.Waiting, "No game is waiting for a player");
        require(msg.sender != game.player1, "Use a different wallet to join");

        game.player2 = msg.sender;
        game.status = GameStatus.Active;
        game.turn = game.player1;
        emit GameStarted(gameId, game.player1, msg.sender, game.target);
    }

    /// @notice Add 1, 2 or 3 to the total. Only the player whose turn it is may move.
    function makeMove(uint8 amount) external {
        require(game.status == GameStatus.Active, "Game is not active");
        require(msg.sender == game.turn, "Not your turn");
        require(amount >= MIN_STEP && amount <= MAX_STEP, "Move must be 1, 2 or 3");
        require(game.total + amount <= game.target, "Move would exceed the target");

        game.total += amount;
        game.lastMover = msg.sender;
        game.lastAmount = amount;
        emit MoveMade(gameId, msg.sender, amount, game.total);

        if (game.total == game.target) {
            game.status = GameStatus.Finished;
            game.winner = msg.sender;
            game.turn = address(0);
            wins[msg.sender] += 1;
            emit GameFinished(gameId, msg.sender, game.target);
        } else {
            game.turn = (msg.sender == game.player1) ? game.player2 : game.player1;
        }
    }

    /// @notice The creator may cancel a match that nobody has joined yet.
    function cancelGame() external {
        require(game.status == GameStatus.Waiting, "Only a waiting game can be cancelled");
        require(msg.sender == game.player1, "Only the creator can cancel");
        game.status = GameStatus.None;
        emit GameCancelled(gameId, msg.sender);
    }

    /// @notice A player in an active match may give up; the opponent gets the win.
    ///         Prevents the single game slot from being blocked by a player who leaves.
    function forfeit() external {
        require(game.status == GameStatus.Active, "Game is not active");
        require(msg.sender == game.player1 || msg.sender == game.player2, "Only a player can forfeit");
        address opponent = (msg.sender == game.player1) ? game.player2 : game.player1;
        game.status = GameStatus.Finished;
        game.winner = opponent;
        game.turn = address(0);
        wins[opponent] += 1;
        emit GameFinished(gameId, opponent, game.target);
    }

    /// @notice Read the full current state (no transaction needed).
    function getGame()
        external
        view
        returns (
            uint256 id,
            address player1,
            address player2,
            address turn,
            uint8 target,
            uint8 total,
            GameStatus status,
            address winner,
            address lastMover,
            uint8 lastAmount
        )
    {
        Game memory g = game;
        return (gameId, g.player1, g.player2, g.turn, g.target, g.total, g.status, g.winner, g.lastMover, g.lastAmount);
    }
}
