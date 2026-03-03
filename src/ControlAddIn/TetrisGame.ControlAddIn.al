controladdin "HN Tetris Game"
{
    RequestedHeight = 660;
    RequestedWidth = 560;
    MinimumHeight = 660;
    MinimumWidth = 560;
    HorizontalStretch = true;
    VerticalStretch = true;

    Scripts = 'src/ControlAddIn/js/tetris.js';
    StartupScript = 'src/ControlAddIn/js/startup.js';
    StyleSheets = 'src/ControlAddIn/css/tetris.css';

    event OnReady();
    event OnGameOver(GameScore: Integer; LinesCleared: Integer; GameLevel: Integer);

    procedure StartGame();
    procedure LoadHighScores(HighScoresJson: Text);
}
