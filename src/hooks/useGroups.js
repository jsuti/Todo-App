import { useEffect, useState } from "react";
import { apiRequest } from "../api/apiRequest";

export function useGroups(currentUserId, zugang) {
  const [groups, setGroups] = useState([]);
  const [currentGroupId, setCurrentGroupId] = useState(null);

  useEffect(() => {
    if (!zugang) return;

    apiRequest(
        "http://localhost:3001/groups",
        {},
        zugang
    )
        .then(setGroups)
        .catch(console.error);
  }, [zugang]);

  useEffect(() => {
    if (!currentUserId || groups.length === 0) return;

    console.log("Angemeldete Benutzer-ID:", currentUserId);
    console.log("Geladene Gruppen:", groups);

    const userGroup = groups.find((group) =>
        group.memberIds?.some(
        (memberId) => String(memberId) === String(currentUserId)
        )
    );

    console.log("Gefundene Gruppe:", userGroup);
    setCurrentGroupId(userGroup?.id ?? null);
  }, [currentUserId, groups]);

  async function joinGroup(groupId) {
    const updatedGroup = await apiRequest(
      `http://localhost:3001/groups/${groupId}/members`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: currentUserId }),
      },
      zugang
    );

    setGroups((currentGroups) =>
      currentGroups.map((group) =>
        group.id === updatedGroup.id ? updatedGroup : group
      )
    );

    setCurrentGroupId(updatedGroup.id);
  }

  async function createGroup(name) {
    const newGroup = await apiRequest(
      "http://localhost:3001/groups",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, userId: currentUserId }),
      },
      zugang
    );

    setGroups((currentGroups) => [...currentGroups, newGroup]);
    setCurrentGroupId(newGroup.id);
  }

  async function leaveGroup() {
    if (!currentGroupId) return;

    await apiRequest(
      `http://localhost:3001/groups/${currentGroupId}/members/${currentUserId}`,
      { method: "DELETE" },
      zugang
    );

    setGroups((currentGroups) =>
      currentGroups.map((group) =>
        group.id === currentGroupId
          ? {
              ...group,
              memberIds: group.memberIds.filter((id) => id !== currentUserId),
            }
          : group
      )
    );

    setCurrentGroupId(null);
  }

  const currentGroup = groups.find(
    (group) => group.id === currentGroupId
  );

  return {
    groups,
    setGroups,
    currentGroupId,
    currentGroup,
    joinGroup,
    createGroup,
    leaveGroup,
  };
}