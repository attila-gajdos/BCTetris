page 91211 "HN Doom High Scores"
{
    Caption = 'Doom High Scores';
    PageType = List;
    ApplicationArea = All;
    UsageCategory = Lists;
    SourceTable = "HN Doom High Score";
    SourceTableView = sorting(Score) order(descending);
    Editable = false;

    layout
    {
        area(Content)
        {
            repeater(Scores)
            {
                field("Player Name"; Rec."Player Name")
                {
                    ApplicationArea = All;
                    ToolTip = 'The player who achieved this score.';
                }
                field(Score; Rec.Score)
                {
                    ApplicationArea = All;
                    ToolTip = 'The score achieved.';
                }
                field(Kills; Rec.Kills)
                {
                    ApplicationArea = All;
                    ToolTip = 'Number of enemies killed.';
                }
                field("Total Enemies"; Rec."Total Enemies")
                {
                    ApplicationArea = All;
                    ToolTip = 'Total enemies in the level.';
                }
                field("Date Played"; Rec."Date Played")
                {
                    ApplicationArea = All;
                    ToolTip = 'When the game was played.';
                }
            }
        }
    }
}
