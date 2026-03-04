table 91210 "HN Doom High Score"
{
    Caption = 'Doom High Score';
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
        field(4; Kills; Integer)
        {
            Caption = 'Kills';
        }
        field(5; "Total Enemies"; Integer)
        {
            Caption = 'Total Enemies';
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
