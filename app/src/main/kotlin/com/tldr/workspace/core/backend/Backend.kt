package com.tldr.workspace.core.backend

import com.tldr.workspace.core.sync.FirestoreWorkspaceSync
import com.tldr.workspace.core.sync.RemoteWorkspace
import com.tldr.workspace.feature.account.data.*
import com.tldr.workspace.feature.calendar.data.CalendarSubscription
import com.tldr.workspace.feature.calendar.data.FirebaseCalendarSubscription
import com.tldr.workspace.feature.chat.data.ChatRepository
import com.tldr.workspace.feature.chat.data.FirebaseChatRepository
import com.tldr.workspace.feature.development.data.RepositorySource
import com.tldr.workspace.feature.development.data.UnconnectedRepositorySource
import com.tldr.workspace.feature.projects.data.FirebaseProjectAccessRepository
import com.tldr.workspace.feature.projects.data.ProjectAccessRepository
import com.tldr.workspace.feature.work.data.FirebaseSharedWorkRepository
import com.tldr.workspace.feature.work.data.SharedWorkRepository
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

/** Position in a paged backend list. Only the backend that issued it reads it. */
internal typealias PageCursor = Any

/**
 * The one place the app chooses its backend. To replace Firebase, implement the contracts
 * and point these bindings and factories at the new classes. See BACKEND.md.
 */
@Module
@InstallIn(SingletonComponent::class)
internal interface BackendModule {
    @Binds @Singleton fun auth(impl: FirebaseAuthRepository): AuthRepository
    @Binds @Singleton fun plans(impl: FirebaseAccountPlanRepository): AccountPlanRepository
    @Binds @Singleton fun usernames(impl: FirebaseUsernameRepository): UsernameRepository
    @Binds @Singleton fun chats(impl: FirebaseChatRepository): ChatRepository
    @Binds @Singleton fun projectAccess(impl: FirebaseProjectAccessRepository): ProjectAccessRepository
    @Binds @Singleton fun calendars(impl: FirebaseCalendarSubscription): CalendarSubscription
    @Binds @Singleton fun workspace(impl: FirestoreWorkspaceSync): RemoteWorkspace
}

/** Factories for the backend objects that screens create for themselves. */
internal object Backends {
    fun userId(): String? = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser?.uid
    fun plans(): AccountPlanRepository = FirebaseAccountPlanRepository()
    fun calendars(context: android.content.Context): CalendarSubscription = FirebaseCalendarSubscription(context)
    fun sharedWork(): SharedWorkRepository = FirebaseSharedWorkRepository()
    fun profilePhotos(uid: String): ProfilePhotoRepository = FirebaseProfilePhotoRepository(uid)
    fun repositories(): RepositorySource = UnconnectedRepositorySource()
}
