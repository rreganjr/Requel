# Requel project version: abc123def456
Feature: Fixture Room
  The fixture project.

  Rule: End a room
    An operator ends a room.

    @UC-000005 @SC-000006 @release:2.2 @smoke-test
    Scenario: End a room
      Given a room is live
      And an operator is signed in
      When Operator opens the admin console
      And Operator presses End
      Then the system ends the room
      And the viewers are told the room ended

    @UC-000005 @SC-000008 @release:2.2 @smoke-test @ui
    Scenario: End from the room list
      When the room list is open
      And Viewer confirms in the dialog
      Then the system ends the room

    @UC-000005 @SC-000009 @release:2.2 @smoke-test
    Scenario: The room already ended
      \Scenario: the operator double-clicks End.
      Then the system reports the room already ended

  Rule: Rehearse a room

    @UC-000015 @SC-000013 @release:2.3
    Scenario: Rehearse in test
      When the primary actor opens the admin console
