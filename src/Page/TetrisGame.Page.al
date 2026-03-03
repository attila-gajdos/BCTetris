page 91200 "HN Tetris Game"
{
    Caption = 'Tetris';
    PageType = Card;
    ApplicationArea = All;
    UsageCategory = Administration;

    layout
    {
        area(Content)
        {
            group(GameArea)
            {
                ShowCaption = false;

                usercontrol(TetrisControl; "HN Tetris Game")
                {
                    ApplicationArea = All;

                    trigger OnReady()
                    begin
                        SendHighScores();
                    end;

                    trigger OnGameOver(GameScore: Integer; LinesCleared: Integer; GameLevel: Integer)
                    begin
                        SaveHighScore(GameScore, LinesCleared, GameLevel);
                        SendHighScores();
                    end;
                }
            }
        }
    }

    actions
    {
        area(Processing)
        {
            action(NewGame)
            {
                Caption = 'New Game';
                Image = Start;
                ApplicationArea = All;
                ToolTip = 'Start a new Tetris game.';

                trigger OnAction()
                begin
                    CurrPage.TetrisControl.StartGame();
                end;
            }
            action(ViewHighScores)
            {
                Caption = 'High Scores';
                Image = List;
                ApplicationArea = All;
                ToolTip = 'View the Tetris high score table.';
                RunObject = page "HN Tetris High Scores";
            }
        }
        area(Promoted)
        {
            group(Category_Process)
            {
                Caption = 'Game';

                actionref(NewGame_Promoted; NewGame) { }
                actionref(ViewHighScores_Promoted; ViewHighScores) { }
            }
        }
    }

    local procedure SaveHighScore(GameScore: Integer; LinesCleared: Integer; GameLevel: Integer)
    var
        TetrisHighScore: Record "HN Tetris High Score";
    begin
        TetrisHighScore.Init();
        TetrisHighScore."Player Name" := CopyStr(UserId(), 1, MaxStrLen(TetrisHighScore."Player Name"));
        TetrisHighScore.Score := GameScore;
        TetrisHighScore."Lines Cleared" := LinesCleared;
        TetrisHighScore.Level := GameLevel;
        TetrisHighScore."Date Played" := CurrentDateTime;
        TetrisHighScore.Insert(true);
    end;

    local procedure SendHighScores()
    var
        TetrisHighScore: Record "HN Tetris High Score";
        ScoresArray: JsonArray;
        ScoreObject: JsonObject;
        ResultText: Text;
    begin
        TetrisHighScore.SetCurrentKey(Score);
        TetrisHighScore.Ascending(false);
        if TetrisHighScore.FindSet() then
            repeat
                Clear(ScoreObject);
                ScoreObject.Add('name', TetrisHighScore."Player Name");
                ScoreObject.Add('score', TetrisHighScore.Score);
                ScoreObject.Add('lines', TetrisHighScore."Lines Cleared");
                ScoreObject.Add('level', TetrisHighScore.Level);
                ScoresArray.Add(ScoreObject);
            until (TetrisHighScore.Next() = 0) or (ScoresArray.Count() >= 10);
        ScoresArray.WriteTo(ResultText);
        CurrPage.TetrisControl.LoadHighScores(ResultText);
    end;
}
