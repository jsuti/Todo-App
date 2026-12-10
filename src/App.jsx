import { useEffect, useState } from "react";
import { Routes, Route } from "react-router-dom";
import { useGroups } from "./hooks/useGroups";
import { useTodos } from "./hooks/useTodos";
import { useAuth } from "./hooks/useAuth";
import Home from "./pages/Home/Home";
import Rangliste from "./pages/Rangliste/Rangliste";
import Einstellungen from "./pages/Einstellungen/Einstellungen";
import Navigation from "./components/Navigation/Navigation";
import TodoFormular from "./forms/TodoFormular";
import GruppeBeitretenFormular from "./forms/GruppeBeitretenFormular";
import GruppeErstellenFormular from "./forms/GruppeErstellenFormular";
import AnmeldungFormular from "./forms/AnmeldungFormular";
import RegistrierungFormular from "./forms/RegistrierungFormular";

const initialCategories = [
  { id: 1, name: "Arbeit", color: "#EDE9FE", textColor: "#6D28D9" },
  { id: 2, name: "Fitness", color: "#FFEDD4", textColor: "#C2410C" },
  { id: 3, name: "Zuhause", color: "#D0FAE5", textColor: "#047857" },
  { id: 4, name: "Lernen", color: "#DFF2FE", textColor: "#0369A1" },
];

function App() {
  const categories = initialCategories;
  const [isTodoFormOpen, setIsTodoFormOpen] = useState(false);
  const [editingTodo, setEditingTodo] = useState(null);
  const [isJoinGroupFormOpen, setIsJoinGroupFormOpen] = useState(false);
  const [isCreateGroupFormOpen, setIsCreateGroupFormOpen] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [loginSuccessMessage, setLoginSuccessMessage] = useState("");

  const {
    users,
    currentUserId,
    zugang,
    isLoggedIn,
    displayName,
    handleLogin,
    handleRegister,
    updateDisplayName,
    refreshUsers
  } = useAuth();

  const {
    todos,
    loadTodos,
    toggleTodo,
    deleteTodo,
    addTodo,
    updateTodo,
  } = useTodos(currentUserId, zugang);

  useEffect(() => {
    if (isLoggedIn && currentUserId && zugang) {
      loadTodos(currentUserId, zugang).catch(console.error);
    }
  }, [isLoggedIn, currentUserId, zugang]);

  async function handleToggleTodo(id) {
    await toggleTodo(id);
    await refreshUsers();
  }

  const {
    groups,
    currentGroup,
    currentGroupId,
    joinGroup,
    createGroup,
    leaveGroup,
  } = useGroups(currentUserId, zugang);

  if (!isLoggedIn) {
    if (isRegistering) {
      return (
        <RegistrierungFormular
          onSubmit={async (credentials) => {
            await handleRegister(credentials);
            setIsRegistering(false);
            setLoginSuccessMessage(
              "Registrierung erfolgreich. Du kannst dich jetzt anmelden."
            );
          }}
          onBack={() => setIsRegistering(false)}
        />
      );
    }

    return (
      <AnmeldungFormular
        onSubmit={handleLogin}
        onRegister={() => {
          setLoginSuccessMessage("");
          setIsRegistering(true);
        }}
        successMessage={loginSuccessMessage}
      />
    );
  }

  return (
    <div className="app">

      <main className="dashboard">
        <Routes>
          <Route
            path="/"
            element={
              <Home
                displayName={displayName}
                todos={todos}
                categories={categories}
                onToggle={handleToggleTodo}
                onDelete={deleteTodo}
                onAdd={() => setIsTodoFormOpen(true)}
                onEdit={setEditingTodo}
              />
            }
          />

          <Route
            path="/rangliste"
            element={
              <Rangliste
                categories={categories}
                currentGroup={currentGroup}
                users={users}
                currentUserId={currentUserId}
              />
            }
          />

          <Route
            path="/einstellungen"
            element={
              <Einstellungen
                displayName={displayName}
                onDisplayNameChange={updateDisplayName}
                hasGroup={Boolean(currentGroup)}
                onAdd={() => setIsTodoFormOpen(true)}
                onLeaveGroup={leaveGroup}
                onJoinGroup={() => setIsJoinGroupFormOpen(true)}
                onCreateGroup={() => setIsCreateGroupFormOpen(true)}
              />
            }
          />
        </Routes>
      </main>

      <Navigation />

      {(isTodoFormOpen || editingTodo) && (
        <TodoFormular
          todo={editingTodo}
          categories={categories}
          onSubmit={editingTodo ? updateTodo : addTodo}
          onClose={() => {
            setIsTodoFormOpen(false);
            setEditingTodo(null);
          }}
        />
      )}

      {isJoinGroupFormOpen && (
        <GruppeBeitretenFormular
          groups={groups.filter((group) => group.id !== currentGroupId)}
          onSubmit={async (groupId) => {
            await joinGroup(groupId);
          }}
          onClose={() => setIsJoinGroupFormOpen(false)}
        />
      )}

      {isCreateGroupFormOpen && (
        <GruppeErstellenFormular
          groups={groups}
          onSubmit={createGroup}
          onClose={() => setIsCreateGroupFormOpen(false)}
        />
      )}

    </div>
  );
}

export default App;