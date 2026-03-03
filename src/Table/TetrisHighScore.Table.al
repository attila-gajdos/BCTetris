table 91200 "HN Tetris High Score"
{
    Caption = 'Tetris High Score';
    DataClassification = CustomerContent;

    fields
    {
        field(1; "Entry No."; Integer)
        {
            Caption = 'Entry No.';
            AutoIncrement = true;
        }
        field(2; "Player Name"; Text[50])
        {
            Caption = 'Player Name';
        }
        field(3; Score; Integer)
        {
            Caption = 'Score';
        }
        field(4; "Lines Cleared"; Integer)
        {
            Caption = 'Lines Cleared';
        }
        field(5; Level; Integer)
        {
            Caption = 'Level';
        }
        field(6; "Date Played"; DateTime)
        {
            Caption = 'Date Played';
        }
    }

    keys
    {
        key(PK; "Entry No.")
        {
            Clustered = true;
        }
        key(ScoreKey; Score)
        {
        }
    }
}
