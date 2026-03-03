page 91201 "HN Tetris High Scores"
{
    Caption = 'Tetris High Scores';
    PageType = List;
    ApplicationArea = All;
    UsageCategory = Lists;
    SourceTable = "HN Tetris High Score";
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
                field("Lines Cleared"; Rec."Lines Cleared")
                {
                    ApplicationArea = All;
                    ToolTip = 'Number of lines cleared.';
                }
                field(Level; Rec.Level)
                {
                    ApplicationArea = All;
                    ToolTip = 'Level reached.';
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
