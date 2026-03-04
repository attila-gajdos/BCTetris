page 91210 "HN Doom Game"
{
    Caption = 'BC Doom';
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

                usercontrol(DoomControl; "HN Doom Game")
                {
                    ApplicationArea = All;

                    trigger OnReady()
                    begin
                        SendHighScores();
                    end;

                    trigger OnGameOver(GameScore: Integer; Kills: Integer; TotalEnemies: Integer)
                    begin
                        SaveHighScore(GameScore, Kills, TotalEnemies);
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
                ToolTip = 'Start a new Doom game.';

                trigger OnAction()
                begin
                    CurrPage.DoomControl.StartGame();
                end;
            }
            action(ViewHighScores)
            {
                Caption = 'High Scores';
                Image = List;
                ApplicationArea = All;
                ToolTip = 'View the Doom high score table.';
                RunObject = page "HN Doom High Scores";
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

    local procedure SaveHighScore(GameScore: Integer; Kills: Integer; TotalEnemies: Integer)
    var
        DoomHighScore: Record "HN Doom High Score";
    begin
        DoomHighScore.Init();
        DoomHighScore."Player Name" := CopyStr(UserId(), 1, MaxStrLen(DoomHighScore."Player Name"));
        DoomHighScore.Score := GameScore;
        DoomHighScore.Kills := Kills;
        DoomHighScore."Total Enemies" := TotalEnemies;
        DoomHighScore."Date Played" := CurrentDateTime;
        DoomHighScore.Insert(true);
    end;

    local procedure SendHighScores()
    var
        DoomHighScore: Record "HN Doom High Score";
        ScoresArray: JsonArray;
        ScoreObject: JsonObject;
        ResultText: Text;
    begin
        DoomHighScore.SetCurrentKey(Score);
        DoomHighScore.Ascending(false);
        if DoomHighScore.FindSet() then
            repeat
                Clear(ScoreObject);
                ScoreObject.Add('name', DoomHighScore."Player Name");
                ScoreObject.Add('score', DoomHighScore.Score);
                ScoreObject.Add('kills', DoomHighScore.Kills);
                ScoreObject.Add('total', DoomHighScore."Total Enemies");
                ScoresArray.Add(ScoreObject);
            until (DoomHighScore.Next() = 0) or (ScoresArray.Count() >= 10);
        ScoresArray.WriteTo(ResultText);
        CurrPage.DoomControl.LoadHighScores(ResultText);
    end;
}
