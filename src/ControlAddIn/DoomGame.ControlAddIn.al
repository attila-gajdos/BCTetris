controladdin "HN Doom Game"
{
    RequestedHeight = 560;
    RequestedWidth = 680;
    MinimumHeight = 560;
    MinimumWidth = 680;
    HorizontalStretch = true;
    VerticalStretch = true;

    Scripts = 'src/ControlAddIn/js/doom.js';
    StartupScript = 'src/ControlAddIn/js/doom-startup.js';
    StyleSheets = 'src/ControlAddIn/css/doom.css';

    event OnReady();
    event OnGameOver(GameScore: Integer; Kills: Integer; TotalEnemies: Integer);

    procedure StartGame();
    procedure LoadHighScores(HighScoresJson: Text);
}
